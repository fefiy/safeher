import type { RightsAskResponse } from '@/lib/contract';
import { signalsDanger } from '@/lib/server/guide';
import { clientIp, handler, json, readJson } from '@/lib/server/http';
import type { Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { askRag, translateAnswer, translatesWithAddis } from '@/lib/server/rights';
import { rightsAskBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

const ADDIS_ABABA = { lat: 9.0108, lng: 38.7613 };

/**
 * POST /api/rights/ask — legal question → answer from Ethiopian law with citations
 * (SPEC M7). Proxies to the Python RAG service (RAG_SERVICE_URL); the app never calls
 * it directly. Danger words → {type: "sos"}. No good match, or the service is down →
 * {type: "fallback"} with nearby free legal aid, so she can still get a person.
 * Amharic and Afaan Oromo answers are written in English and translated by Addis AI
 * when ADDIS_AI_API_KEY is set (Groq's Amharic and Oromo are weak).
 * The question is not stored or logged.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, rightsAskBody);
  limit([{ key: `rights:ip:${clientIp(req)}`, limit: 60, windowMs: HOUR }]);

  if (signalsDanger(body.text)) {
    return json<RightsAskResponse>({ type: 'sos' });
  }

  // Amharic / Oromo: ask in English (Groq writes it better), then translate with Addis AI.
  const viaAddis = translatesWithAddis(body.language);
  let result = await askRag(body.text, viaAddis ? 'en' : body.language);
  if (viaAddis && result?.type === 'answer') {
    const translated = await translateAnswer(result.text, body.language as 'am' | 'om');
    result = translated ? { ...result, text: translated } : await askRag(body.text, body.language);
  }
  if (result && result.type !== 'fallback') {
    return json<RightsAskResponse>(result);
  }
  return json<RightsAskResponse>({
    type: 'fallback',
    suggestedServiceIds: await nearbyLegalAid(body.location ?? ADDIS_ABABA),
  });
});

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
