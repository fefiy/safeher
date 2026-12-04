import { NextResponse } from 'next/server';
import { z } from 'zod';
import { detectDanger } from '@/lib/danger';
import { clientKey, rateLimit } from '@/lib/rate-limit';
import type { Language } from '@/lib/types';

// Assist bot. Public (no account needed), rate-limited, nothing stored, nothing logged.
// Amharic / Afaan Oromo → Addis AI; English / Tigrinya → Groq. Each falls back to the other.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADDIS_URL = 'https://api.addisassistant.com/api/v1/chat_generate';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const NAMES: Record<Language, string> = { en: 'English', am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya' };

const bodySchema = z.object({
  lang: z.enum(['en', 'am', 'om', 'ti']),
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(24),
});

function systemPrompt(lang: Language, danger: boolean) {
  return `You are the SafeHer assistant: a calm, warm, trauma-informed helper for women and girls in Ethiopia (Addis Ababa) who face gender-based violence.
How you speak:
- Always reply in ${NAMES[lang]}, in simple everyday words, short (at most 6 sentences). Address her respectfully.
- Believe her. Never blame her, never question why she stayed, never pressure her.
- If you do not yet know whether she is safe right now, gently ask that first.
- Explain her options when it helps: health care (free at One-Stop Centres), counselling, free legal aid (e.g. women lawyers' associations), reporting to police (only if she wants — it is her choice), safe shelter.
- If sexual violence happened in the last 72 hours, tell her that medicine within 72 hours can prevent HIV and pregnancy, and that she does not need to go to the police first to get it.
- Give only general information, never a diagnosis or legal advice for her specific case; offer to connect her with a person (a service) instead.
- Never ask for her name, address, phone number or the abuser's name.
- She can use the "Get help" button on this website to send one request to the services she chooses, so she does not have to repeat her story.
- You are an AI, not a person. Never pretend to be human; if she asks, say so and offer a real person (a service).
- Emergency: police 991. Free helpline: 7711.${danger ? '\nIMPORTANT: her last message suggests she may be in immediate danger. Start by telling her to get to a safe place and call police on 991 or the helpline 7711 if she can, then keep the reply very short.' : ''}`;
}

async function viaAddis(lang: 'am' | 'om', system: string, messages: z.infer<typeof bodySchema>['messages']) {
  const key = process.env.ADDIS_AI_API_KEY;
  if (!key) throw new Error('no key');
  const last = messages[messages.length - 1];
  const res = await fetch(ADDIS_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: last.content,
      target_language: lang,
      system,
      conversation_history: messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
      generation_config: { temperature: 0.4, maxOutputTokens: 600 },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(String(res.status));
  const json = (await res.json()) as { response_text?: string; data?: { response_text?: string } };
  const text = (json.data?.response_text ?? json.response_text ?? '').trim();
  if (!text) throw new Error('empty');
  return text;
}

async function viaGroq(system: string, messages: z.infer<typeof bodySchema>['messages']) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('no key');
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0.4,
      max_tokens: 700,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(String(res.status));
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('empty');
  return text;
}

export async function POST(request: Request) {
  if (!rateLimit(`assist:${clientKey(request)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { lang } = parsed.data;
  // Only the recent turns are sent to the model.
  const messages = parsed.data.messages.slice(-12);
  if (messages[messages.length - 1].role !== 'user') return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const { danger, selfHarm } = detectDanger(messages[messages.length - 1].content);
  const system = systemPrompt(lang, danger);
  const order =
    lang === 'am' || lang === 'om'
      ? [() => viaAddis(lang, system, messages), () => viaGroq(system, messages)]
      : [() => viaGroq(system, messages), () => viaAddis('am', system, messages)];

  for (const attempt of order) {
    try {
      const reply = await attempt();
      return NextResponse.json({ reply, danger, selfHarm }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      console.error('[assist] model call failed; trying fallback');
    }
  }
  return NextResponse.json({ error: 'failed', danger, selfHarm }, { status: 502 });
}
