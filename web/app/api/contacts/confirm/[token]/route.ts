import { check, handler, type Ctx } from '@/lib/server/http';
import { db } from '@/lib/server/supabase';

/** GET /api/contacts/confirm/:token — the link in the "you were added" SMS. */
export const GET = handler(async (_req: Request, ctx: Ctx<{ token: string }>) => {
  const { token } = await ctx.params;
  const ok = /^[a-f0-9]{32}$/.test(token);
  const rows = ok
    ? ((check(
        await db().from('trusted_contacts').update({ confirmed: true }).eq('confirm_token', token).select('id'),
      ) ?? []) as unknown[])
    : [];
  const confirmed = rows.length > 0;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SafeHer</title>
<style>body{font-family:system-ui,sans-serif;background:#fff9fb;color:#2a1f2d;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{max-width:420px;text-align:center}h1{font-size:22px}</style></head>
<body><main><h1>${confirmed ? 'Thank you — you are confirmed.' : 'This link is not valid.'}</h1>
<p>${confirmed ? 'If you ever get a SafeHer SOS, stay calm, open the live-location link and follow the instructions. Do not call back.' : 'Ask the person who added you to save you as a contact again.'}</p></main></body></html>`;
  return new Response(html, {
    status: confirmed ? 200 : 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
});
