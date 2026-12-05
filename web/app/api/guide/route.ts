import type { GuideResponse, Service } from '@/lib/contract';
import { addisChat } from '@/lib/server/addisai';
import { env } from '@/lib/server/env';
import { groqJson } from '@/lib/server/groq';
import {
  finalizeGuide,
  guideSystemPrompt,
  helpHint,
  helpLine,
  ruleBasedGuide,
  trimHistory,
} from '@/lib/server/guide';
import { clientIp, handler, json, readJson } from '@/lib/server/http';
import { toService, type Row } from '@/lib/server/mappers';
import { HOUR, limit } from '@/lib/server/rateLimit';
import { guideBody } from '@/lib/server/schemas';
import { db } from '@/lib/server/supabase';

const ADDIS_ABABA = { lat: 9.0108, lng: 38.7613 };

/**
 * POST /api/guide — AI help guide (SPEC M2). Returns {reply, suggestedServiceIds, showSOS}.
 *
 * Models:
 *  - Groq (GROQ_API_KEY) picks the services and decides on SOS (JSON), and writes the
 *    reply in English and Tigrinya.
 *  - Addis AI (ADDIS_AI_API_KEY) writes the reply in Amharic and Afaan Oromo, run in
 *    parallel with Groq, because it is much better in those languages.
 *  - Keyword rules fill in whatever is missing, so the guide never fails her.
 * Danger words always turn on showSOS, whatever the model says. Nothing is stored.
 */
export const POST = handler(async (req: Request) => {
  const body = await readJson(req, guideBody);
  limit([{ key: `guide:ip:${clientIp(req)}`, limit: 120, windowMs: HOUR }]);

  const services = await loadServices(body.location ?? ADDIS_ABABA);
  const history = trimHistory(body.history);
  const system = guideSystemPrompt(body.language, services);

  const addisLang = body.language === 'am' || body.language === 'om' ? body.language : null;
  const [routing, addisReply] = await Promise.all([
    env('GROQ_API_KEY')
      ? groqJson<Partial<GuideResponse>>([
          { role: 'system', content: system },
          ...history,
          { role: 'user', content: body.message },
        ]).catch(() => null)
      : Promise.resolve(null),
    env('ADDIS_AI_API_KEY') && addisLang
      ? addisChat({
          // Addis follows instructions in the prompt much better than in `system`.
          prompt: [
            body.message,
            '',
            `[Guide instructions: reply to her in 2-4 calm sentences, speaking to her as a woman. ${helpHint(body.message)} If she may be in danger, tell her to hold the SOS button for 3 seconds.]`,
          ].join('\n'),
          language: addisLang,
          system: `${system}\n\n${helpHint(body.message)}\nAnswer with plain text only (no JSON).`,
          history,
        }).catch(() => '')
      : Promise.resolve(''),
  ]);

  const rules = ruleBasedGuide(body.message, body.language, services);
  // Models rarely name services in Amharic / Oromo / Tigrinya, so add one fixed line that does.
  const withHelp = (reply: string) =>
    body.language === 'en' ? reply : [reply, helpLine(body.message, body.language, reply)].filter(Boolean).join('\n\n');

  if (routing) {
    const out = finalizeGuide(routing, body.message, services, rules.reply);
    return json<GuideResponse>({
      ...out,
      reply: withHelp(addisReply || out.reply),
      suggestedServiceIds: out.suggestedServiceIds.length ? out.suggestedServiceIds : rules.suggestedServiceIds,
    });
  }
  return json<GuideResponse>({ ...rules, reply: addisReply ? withHelp(addisReply) : rules.reply });
});

async function loadServices(point: { lat: number; lng: number }): Promise<Service[]> {
  try {
    const { data } = await db().rpc('nearby_services', { lat: point.lat, lng: point.lng, category: null, max_results: 12 });
    return ((data ?? []) as Row[]).map(toService);
  } catch {
    return [];
  }
}
