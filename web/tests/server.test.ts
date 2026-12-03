import { beforeEach, describe, expect, test } from 'vitest';
import type { Service } from '@/lib/contract';
import { isEmergencyNumber, normalizeCaseCode, normalizeEthiopianPhone, randomCode } from '@/lib/phone';
import { issueToken, verifyToken } from '@/lib/server/auth';
import {
  finalizeGuide,
  guideSystemPrompt,
  parseUrgency,
  ruleBasedGuide,
  ruleBasedUrgency,
  signalsDanger,
  trimHistory,
} from '@/lib/server/guide';
import { ApiError } from '@/lib/server/http';
import { hit, limit, resetRateLimits } from '@/lib/server/rateLimit';
import { createReportBody, saveContactsBody, verifyOtpBody } from '@/lib/server/schemas';

const SECRET = 'test-secret';

const services: Service[] = [
  { id: 'a', name: 'One-Stop', category: 'health', address: '', phone: '', hours: '24/7', location: { lat: 9, lng: 38.7 } },
  { id: 'b', name: 'EWLA', category: 'legal', address: '', phone: '', hours: '', location: { lat: 9, lng: 38.7 } },
  { id: 'c', name: 'Counseling', category: 'psychosocial', address: '', phone: '', hours: '', location: { lat: 9, lng: 38.7 } },
  { id: 'd', name: 'Police unit', category: 'protection', address: '', phone: '', hours: '', location: { lat: 9, lng: 38.7 } },
];

describe('phone and codes', () => {
  test('normalizes Ethiopian numbers and refuses 991', () => {
    expect(normalizeEthiopianPhone('0911 234 567')).toBe('+251911234567');
    expect(normalizeEthiopianPhone('+251711234567')).toBe('+251711234567');
    expect(normalizeEthiopianPhone('991')).toBeNull();
    expect(isEmergencyNumber('991')).toBe(true);
  });

  test('random codes match SS-#### / Q-####', () => {
    expect(randomCode('SS', 4, () => 0)).toBe('SS-1000');
    expect(randomCode('SS', 4, () => 0.9999)).toMatch(/^SS-9\d{3}$/);
    expect(randomCode('Q', 5)).toMatch(/^Q-\d{5}$/);
    expect(normalizeCaseCode('ss4821')).toBe('SS-4821');
  });
});

describe('session tokens', () => {
  test('round-trip', () => {
    const t = issueToken('user-1', Date.now(), SECRET);
    expect(verifyToken(t, Date.now(), SECRET)).toBe('user-1');
  });

  test('rejects tampering, the wrong secret and expiry', () => {
    const t = issueToken('user-1', Date.now(), SECRET);
    const [payload, sig] = t.split('.');
    const forged = `${Buffer.from(JSON.stringify({ sub: 'user-2', iat: Math.floor(Date.now() / 1000) })).toString('base64url')}.${sig}`;
    expect(verifyToken(forged, Date.now(), SECRET)).toBeNull();
    expect(verifyToken(`${payload}.x${sig}`, Date.now(), SECRET)).toBeNull();
    expect(verifyToken(t, Date.now(), 'other')).toBeNull();
    expect(verifyToken(t, Date.now() + 400 * 86_400_000, SECRET)).toBeNull();
    expect(verifyToken('garbage', Date.now(), SECRET)).toBeNull();
  });
});

describe('rate limit', () => {
  beforeEach(() => resetRateLimits());

  test('allows up to the limit in a window, then 429 with Retry-After', () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(hit('k', 3, 60_000, now).ok).toBe(true);
    expect(hit('k', 3, 60_000, now + 1000)).toEqual({ ok: false, retryAfterSeconds: 59 });
    expect(hit('k', 3, 60_000, now + 60_000).ok).toBe(true);
    expect(() => limit([{ key: 'j', limit: 0, windowMs: 1000 }])).not.toThrow();
    try {
      limit([{ key: 'j', limit: 0, windowMs: 1000 }]);
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).code).toBe('rate_limited');
    }
  });
});

describe('request schemas', () => {
  test('verify body normalizes the phone and checks the PIN', () => {
    const ok = verifyOtpBody.parse({ phone: '0911234567', code: '123456', pin: '1234', language: 'am' });
    expect(ok.phone).toBe('+251911234567');
    expect(() => verifyOtpBody.parse({ phone: '0911234567', code: '123456', pin: '12', language: 'am' })).toThrow();
  });

  test('contacts: 1–3, never 991', () => {
    const userId = '00000000-0000-4000-8000-000000000000';
    expect(() => saveContactsBody.parse({ userId, contacts: [] })).toThrow();
    expect(() => saveContactsBody.parse({ userId, contacts: [{ name: 'x', phone: '991', order: 1 }] })).toThrow();
    expect(saveContactsBody.parse({ userId, contacts: [{ name: 'Hana', phone: '0911000000', order: 1 }] }).contacts[0].phone).toBe(
      '+251911000000',
    );
  });

  test('reports accept only evidence paths from /api/evidence', () => {
    const base = {
      abuseType: 'physical',
      description: 'x',
      occurredAt: '2026-11-26T09:30:00.000Z',
      consent: 'want_help',
    };
    expect(createReportBody.parse({ ...base, evidencePaths: ['reports/2026-11-27/a.jpg'] }).evidencePaths).toHaveLength(1);
    expect(() => createReportBody.parse({ ...base, evidencePaths: ['alerts/x/00001.wav'] })).toThrow();
    expect(() => createReportBody.parse({ ...base, evidencePaths: ['../secret'] })).toThrow();
  });
});

describe('help guide', () => {
  test('danger words in all four languages', () => {
    expect(signalsDanger('he has a knife')).toBe(true);
    expect(signalsDanger('ይገድለኛል ብሎ ዛተ')).toBe(true);
    expect(signalsDanger('na ajjeesa jedhe')).toBe(true);
    expect(signalsDanger('ክቐትለኒ እዩ')).toBe(true);
    expect(signalsDanger('I want to know about divorce')).toBe(false);
  });

  test('model output is cleaned: unknown ids dropped, SOS forced on danger', () => {
    const out = finalizeGuide(
      { reply: 'Hold SOS', suggestedServiceIds: ['a', 'zzz', 'b', 'c', 'd'], showSOS: false },
      'he has a knife',
      services,
      'fallback',
    );
    expect(out.suggestedServiceIds).toEqual(['a', 'b', 'c']);
    expect(out.showSOS).toBe(true);
    expect(finalizeGuide(null, 'hello', services, 'fallback')).toEqual({
      reply: 'fallback',
      suggestedServiceIds: [],
      showSOS: false,
    });
  });

  test('rule fallback routes by need', () => {
    expect(ruleBasedGuide('I was raped and I am bleeding', 'en', services).suggestedServiceIds).toContain('a');
    expect(ruleBasedGuide('I want to go to the police', 'en', services).suggestedServiceIds).toEqual(['b', 'd']);
    expect(ruleBasedGuide('ባለቤቴ ይገድለኛል', 'am', services).showSOS).toBe(true);
  });

  test('system prompt names the language and lists only given ids', () => {
    const p = guideSystemPrompt('am', services);
    expect(p).toContain('Amharic');
    expect(p).toContain('id=a');
    expect(p).toContain('never blame'.replace('never', 'Never'));
  });

  test('history is trimmed', () => {
    const h = Array.from({ length: 20 }, (_, i) => ({ role: 'user' as const, content: `m${i}` }));
    expect(trimHistory(h)).toHaveLength(8);
    expect(trimHistory(h)[0].content).toBe('m12');
  });
});

describe('urgency', () => {
  test('rules', () => {
    const now = new Date().toISOString();
    expect(ruleBasedUrgency({ abuseType: 'sexual', description: 'x', occurredAt: now })).toBe('high');
    expect(ruleBasedUrgency({ abuseType: 'emotional', description: 'he said he will kill me', occurredAt: now })).toBe('high');
    expect(ruleBasedUrgency({ abuseType: 'physical', description: 'hit me', occurredAt: now })).toBe('high');
    expect(ruleBasedUrgency({ abuseType: 'emotional', description: 'insults', occurredAt: now })).toBe('medium');
    expect(ruleBasedUrgency({ abuseType: 'online', description: 'messages', occurredAt: now })).toBe('low');
  });

  test('parse', () => {
    expect(parseUrgency('high')).toBe('high');
    expect(parseUrgency('urgent')).toBeNull();
  });
});
