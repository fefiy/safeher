import { afterEach, describe, expect, test, vi } from 'vitest';
import { normalizeQuestionCode } from '@/lib/phone';
import { askRag, stripContactDetails } from '@/lib/server/rights';
import { createLegalQuestionBody, rightsAskBody } from '@/lib/server/schemas';

describe('question codes', () => {
  test('normalizes Q-codes', () => {
    expect(normalizeQuestionCode('q7315')).toBe('Q-7315');
    expect(normalizeQuestionCode(' Q-123456 ')).toBe('Q-123456');
    expect(normalizeQuestionCode('SS-4821')).toBeNull();
    expect(normalizeQuestionCode('Q-12')).toBeNull();
  });
});

describe('stripContactDetails', () => {
  test('removes phone numbers and e-mail, keeps law numbers and ages', () => {
    const out = stripContactDetails(
      'Call me on +251 911 234 567 or 0911-234-567, mail me@example.com. Art. 564 of Proclamation 414/2004, I am 16.',
    );
    expect(out).not.toMatch(/911/);
    expect(out).not.toMatch(/example\.com/);
    expect(out).toContain('Art. 564');
    expect(out).toContain('414/2004');
    expect(out).toContain('I am 16');
  });
});

describe('schemas', () => {
  test('rights ask needs text and a known language', () => {
    expect(rightsAskBody.safeParse({ text: 'hi', language: 'am' }).success).toBe(true);
    expect(rightsAskBody.safeParse({ text: '', language: 'am' }).success).toBe(false);
    expect(rightsAskBody.safeParse({ text: 'hi', language: 'fr' }).success).toBe(false);
  });
  test('a lawyer question needs a few words', () => {
    expect(createLegalQuestionBody.safeParse({ question: 'ok', language: 'en' }).success).toBe(false);
  });
});

describe('askRag', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  test('null when the service is not configured', async () => {
    vi.stubEnv('RAG_SERVICE_URL', '');
    expect(await askRag('question', 'en')).toBeNull();
  });

  test('passes an answer through and sends the key', async () => {
    vi.stubEnv('RAG_SERVICE_URL', 'http://rag.test/');
    vi.stubEnv('RAG_SERVICE_KEY', 'k');
    const fetchMock = vi.fn(async () =>
      Response.json({
        type: 'answer',
        text: 'Under Art. 564 ...',
        citations: [{ lawName: 'Criminal Code', article: 'Art. 564', title: 't', excerpt: 'e' }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const out = await askRag('my husband beats me', 'en');
    expect(out?.type).toBe('answer');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://rag.test/ask');
    expect((init.headers as Record<string, string>)['x-rag-key']).toBe('k');
    expect(JSON.parse(String(init.body))).toEqual({ text: 'my husband beats me', lang: 'en' });
  });

  test('null on a malformed reply or a network error', async () => {
    vi.stubEnv('RAG_SERVICE_URL', 'http://rag.test');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ type: 'answer', text: '' })));
    expect(await askRag('q', 'en')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))));
    expect(await askRag('q', 'en')).toBeNull();
  });
});

describe('phone-first SMS schemas', () => {
  test('fallback takes 1-3 Ethiopian numbers', async () => {
    const { smsFallbackBody, alertSafeBody, createAlertBody } = await import('@/lib/server/schemas');
    expect(smsFallbackBody.parse({ phones: ['0911234567'] }).phones).toEqual(['+251911234567']);
    expect(smsFallbackBody.safeParse({ phones: [] }).success).toBe(false);
    expect(smsFallbackBody.safeParse({ phones: ['991'] }).success).toBe(false);
    expect(alertSafeBody.parse({ pin: '1234', smsFromPhone: true, smsFailedPhones: [] }).smsFromPhone).toBe(true);
    expect(
      createAlertBody.parse({ userId: '00000000-0000-4000-8000-000000000000', trigger: 'button', smsFromPhone: true })
        .smsFromPhone,
    ).toBe(true);
  });
});
