import { z } from 'zod';
import type { RightsAskResponse } from '@/lib/contract';
import { detectDanger } from '@/lib/danger';
import { keepsSafetyTerms } from '@/lib/glossary';
import { askBuiltin, type Citation } from '@/lib/rights-answer';
import { getServices } from '@/lib/services';
import { signalsDanger } from '@/lib/server/guide';
import { clientIp, handler, json } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { askRag, translateAnswer, translatesWithAddis } from '@/lib/server/rights';
import { db } from '@/lib/server/supabase';
import type { Language } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADDIS_ABABA = { lat: 9.0108, lng: 38.7613 };

// Mobile sends {text, language, location?}; the website sends {text, lang}.
const body = z
  .object({
    text: z.string().trim().min(1).max(2000),
    language: z.enum(['en', 'am', 'om', 'ti']).optional(),
    lang: z.enum(['en', 'am', 'om', 'ti']).optional(),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
  })
  .transform((b) => ({ text: b.text, language: (b.language ?? b.lang ?? 'en') as Language, location: b.location }));

type LegalAid = { id: string; name: string; phone: string | null; address: string | null; hours: string | null };

/**
 * POST /api/rights/ask — legal question → answer from Ethiopian law with citations (SPEC M7).
 * 1. Danger words → {type: "sos"} (emergency first).
 * 2. The Python RAG service (RAG_SERVICE_URL). Amharic / Afaan Oromo answers are written in
 *    English and translated by Addis AI; a translation that softens a word about violence
 *    (lib/glossary.ts) is not used.
 * 3. If the service is not running: the built-in answerer, which may only cite the vetted
 *    articles in lib/rights.ts.
 * 4. No good match → {type: "fallback"} with nearby free legal aid and Ask a lawyer.
 * Response keeps the mobile contract (RightsAskResponse); the extra fields (legalAid,
 * source, answerLang, unavailable, selfHarm) are used by the website.
 * The question is not stored or logged.
 */
export const POST = handler(async (req: Request) => {
  const b = body.parse(await req.json().catch(() => null));
  limit([{ key: `rights:ip:${clientIp(req)}`, limit: 60, windowMs: HOUR }]);

  const local = detectDanger(b.text);
  if (signalsDanger(b.text) || local.danger) {
    return json<RightsAskResponse & { selfHarm: boolean }>({ type: 'sos', selfHarm: local.selfHarm });
  }

  const legalAid = await legalAidList();

  // 2. Python RAG
  const viaAddis = translatesWithAddis(b.language);
  let rag = await askRag(b.text, viaAddis ? 'en' : b.language);
  if (viaAddis && rag?.type === 'answer') {
    const translated = await translateAnswer(rag.text, b.language as 'am' | 'om');
    const safe = translated && keepsSafetyTerms(b.language, rag.text, translated);
    rag = safe ? { ...rag, text: translated } : await askRag(b.text, b.language);
  }
  if (rag?.type === 'sos') return json<RightsAskResponse>({ type: 'sos' });
  if (rag?.type === 'answer') {
    return json({ ...rag, source: 'rag', answerLang: b.language, legalAid });
  }

  // 3. Built-in answerer when the RAG service is not running
  let unavailable = false;
  if (!rag) {
    const builtin = await askBuiltin(b.text, b.language);
    if (builtin?.type === 'answer') {
      const citations = builtin.citations.map((c: Citation) => ({ ...c, title: c.title ?? '', excerpt: c.excerpt ?? '' }));
      return json({ type: 'answer', text: builtin.text, citations, source: 'builtin', answerLang: builtin.answerLang, legalAid });
    }
    unavailable = builtin === null;
  }

  // 4. Fallback: free legal aid and Ask a lawyer
  const nearby = await nearbyLegalAid(b.location ?? ADDIS_ABABA);
  const ids = nearby.length ? nearby : legalAid.map((s) => s.id);
  const suggested = legalAid.filter((s) => ids.includes(s.id));
  return json({
    type: 'fallback',
    suggestedServiceIds: ids,
    legalAid: suggested.length ? suggested : legalAid,
    unavailable,
  });
});

async function legalAidList(): Promise<LegalAid[]> {
  return (await getServices())
    .filter((s) => s.category === 'legal')
    .slice(0, 4)
    .map((s) => ({ id: s.id, name: s.name, phone: s.phone, address: s.address, hours: s.hours }));
}

async function nearbyLegalAid(point: { lat: number; lng: number }): Promise<string[]> {
  try {
    const { data } = await db().rpc('nearby_services', {
      lat: point.lat,
      lng: point.lng,
      category: 'legal',
      max_results: 3,
    });
    return ((data ?? []) as Row[]).map((r) => String(r.id));
  } catch {
    return [];
  }
}
