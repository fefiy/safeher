import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { detectDanger } from '@/lib/danger';
import { clientKey, rateLimit } from '@/lib/rate-limit';
import { askBuiltin, askRag, type RightsResult } from '@/lib/rights-answer';
import { getServices } from '@/lib/services';

// Know your rights: public, rate-limited, nothing stored, question text never logged.
// Danger first; then the Python RAG service; then the built-in answerer; then legal aid.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  text: z.string().trim().min(3).max(1500),
  lang: z.enum(['en', 'am', 'om', 'ti']),
});

export async function POST(request: Request) {
  const session = await getSession();
  const key = session ? `rights:user:${session.userId}` : `rights:ip:${clientKey(request)}`;
  if (!rateLimit(key, session ? 30 : 12, 10 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const { text, lang } = parsed.data;

  const { danger, selfHarm } = detectDanger(text);
  if (danger) return reply({ type: 'sos' }, { selfHarm });

  let result: RightsResult | null = await askRag(text, lang);
  if (!result) result = await askBuiltin(text, lang);

  // Legal aid to show next to every non-answer (and as a "talk to a person" option).
  const legalAid = (await getServices())
    .filter((s) => s.category === 'legal')
    .slice(0, 4)
    .map((s) => ({ id: s.id, name: s.name, phone: s.phone, address: s.address, hours: s.hours }));

  if (!result) return reply({ type: 'unavailable' }, { legalAid });
  if (result.type === 'fallback') {
    const ids = new Set(result.suggestedServiceIds);
    const suggested = ids.size ? legalAid.filter((s) => ids.has(s.id)) : [];
    return reply({ type: 'fallback' }, { legalAid: suggested.length ? suggested : legalAid });
  }
  return reply(result, { legalAid });
}

function reply(result: RightsResult | { type: 'unavailable' | 'fallback' }, extra: Record<string, unknown>) {
  return NextResponse.json({ ...result, ...extra }, { headers: { 'Cache-Control': 'no-store' } });
}
