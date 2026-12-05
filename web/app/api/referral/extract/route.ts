import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import {
  ABUSE_TYPES,
  INJURED_OPTIONS,
  NEED_OPTIONS,
  WHEN_OPTIONS,
  extractionSchema,
  type Extraction,
} from '@/lib/referral';

// Reads her story (typed or transcribed) and suggests answers for the Create referral steps.
// It never fills in consent and never submits: she checks every answer herself.
// The story is not stored and not logged.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

const bodySchema = z.object({ text: z.string().min(1).max(8000) });

const SYSTEM = `You help a GBV case worker in Ethiopia fill an intake form from a survivor's own words.
The text may be in Amharic, Afaan Oromo, Tigrinya or English. Read it carefully and answer ONLY with JSON:
{
  "abuseTypes": array of any of "physical","sexual","emotional","economic","online" that the text clearly describes,
  "when": one of "today","yesterday","days_2_3","longer","unknown" for the most recent incident ("last night" = "yesterday"), or null if not said,
  "injured": "yes","no" or "unsure", or null if not said,
  "needs": array of any of "health","psychosocial","legal","police","shelter","livelihood" that she ASKS FOR or clearly wants,
  "inDanger": true if she says she is in danger right now or cannot go home safely, false if she says she is safe, null if not said
}
Rules: only include what the text supports; do not guess; do not add needs she did not ask for (police only if she wants to report).
Rape, forced sex or any unwanted sexual act is "sexual" (add "physical" only if beating is ALSO described).
Amharic: ደፈረ / መደፈር / አስገድዶ = rape (sexual); ደበደበ / መታ = beating (physical); ትናንት ማታ = last night ("yesterday"); ሐኪም / ሆስፒታል / ጤና = health; ጠበቃ / ሕግ / ፍርድ ቤት = legal; ምክር = psychosocial; መጠለያ = shelter.
Afaan Oromo: gudeeduu / humnaan = rape (sexual); reebuu = beating (physical); kaleessa = yesterday; hakima / hospitaala / fayyaa = health; abukaatoo / seera / mana murtii = legal; gorsa = psychosocial.
"injured" is "yes" only if she mentions pain, wounds, bleeding or needing treatment for an injury; otherwise null.
Do not include any other keys. Do not repeat her words.`;

/** Keyword fallback when no LLM key is configured. Deliberately cautious. */
function heuristic(text: string): Extraction {
  const s = text.toLowerCase();
  const has = (...words: string[]) => words.some((w) => s.includes(w));
  const abuseTypes: Extraction['abuseTypes'] = [];
  if (has('hit', 'beat', 'slap', 'kick', 'punch', 'ደበደ', 'መታ', 'ይመታ', 'reebe', 'rukute')) abuseTypes.push('physical');
  if (has('rape', 'sexual', 'forced me', 'ደፈረ', 'አስገድዶ', 'gudeede', 'humna')) abuseTypes.push('sexual');
  if (has('threat', 'insult', 'scare', 'ያስፈራራ', 'ይሰድበ', 'doorsis')) abuseTypes.push('emotional');
  if (has('money', 'salary', 'property', 'ገንዘብ', 'ደሞዝ', 'qarshii')) abuseTypes.push('economic');
  if (has('online', 'facebook', 'telegram', 'tiktok', 'photo', 'ፎቶ', 'ቴሌግራም')) abuseTypes.push('online');

  let when: Extraction['when'] = null;
  if (has('today', 'this morning', 'ዛሬ', "har'a")) when = 'today';
  else if (has('yesterday', 'last night', 'ትናንት', 'ማታ', 'kaleessa')) when = 'yesterday';

  const needs: Extraction['needs'] = [];
  if (has('doctor', 'hospital', 'clinic', 'health', 'ሐኪም', 'ሆስፒታል', 'ጤና', 'hakima', 'fayya')) needs.push('health');
  if (has('lawyer', 'legal', 'court', 'divorce', 'ጠበቃ', 'ሕግ', 'ፍርድ', 'ፍቺ', 'abukaatoo', 'seera')) needs.push('legal');
  if (has('counsel', 'talk to someone', 'ምክር', 'gorsa')) needs.push('psychosocial');
  if (has('report to police', 'police', 'ፖሊስ', 'poolisii')) needs.push('police');
  if (has('shelter', 'safe place', 'nowhere to', 'መጠለያ', 'iddoo nagaa')) needs.push('shelter');

  return {
    abuseTypes,
    when,
    injured: has('hurt', 'injur', 'bleed', 'ቆስ', 'ደም', 'madaa') ? 'yes' : null,
    needs,
    inDanger: has('not safe', 'in danger', 'ደህንነት አይሰማኝም', 'አደጋ ላይ') ? true : null,
  };
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { text } = parsed.data;

  const key = process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json({ result: heuristic(text), source: 'keywords' });

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: text },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = JSON.parse(json.choices?.[0]?.message?.content ?? '{}');
    // Drop anything outside the allowed values instead of failing the whole answer.
    const pick = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);
    const result = extractionSchema.safeParse({
      abuseTypes: Array.isArray(raw.abuseTypes) ? raw.abuseTypes.filter((x: unknown) => pick(ABUSE_TYPES, x)) : [],
      needs: Array.isArray(raw.needs) ? raw.needs.filter((x: unknown) => pick(NEED_OPTIONS, x)) : [],
      when: pick(WHEN_OPTIONS, raw.when) ? raw.when : null,
      injured: pick(INJURED_OPTIONS, raw.injured) ? raw.injured : null,
      inDanger: typeof raw.inDanger === 'boolean' ? raw.inDanger : null,
    });
    if (!result.success) throw new Error('invalid shape');
    // Safety net: never lose a type the keywords found (missing "sexual" would skip the 72h alert).
    const keywords = heuristic(text);
    result.data.abuseTypes = Array.from(new Set([...result.data.abuseTypes, ...keywords.abuseTypes]));
    return NextResponse.json({ result: result.data, source: 'ai' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    console.error('[referral/extract] model call failed; using keywords');
    return NextResponse.json({ result: heuristic(text), source: 'keywords' });
  }
}
