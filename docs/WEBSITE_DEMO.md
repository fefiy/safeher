# SafeHer website — demo script and launch checklist (W8)

## 1. One-time setup

1. Supabase SQL editor: run `web/supabase/migrations/` **1 → 7 in order**.
2. Supabase → Database → Extensions: enable `pg_cron` (escalation), then re-run migration 6 if it printed "pg_cron not available".
3. Supabase → Authentication → URL configuration: add the site URL and `<site>/auth/confirm` as a redirect.
4. `cd web && node --env-file=.env scripts/seed-demo.mjs` — creates the organisations, demo services and one staff login per role. The passwords go to `web/supabase/.seed-accounts.local.json` (git-ignored). Never paste them in chat or slides.
5. `DEMO_MODE=true` only on the demo deployment (shows the staff role switcher).

## 2. Demo flow (about 7 minutes)

Use a phone browser for her, a laptop for the staff portal. Two browsers, so the sessions don't mix.

| # | Who | Where | What to show |
|---|---|---|---|
| 1 | Her (phone) | Home | Neutral look, language switch to Amharic, **Quick Exit** (and Esc twice on the laptop). Come back. |
| 2 | Her | Assist bot | Speak in Amharic: "my husband hit me yesterday and forced me". Calm reply; ask about safety. Tap **Create a referral from this**. |
| 3 | Her | Sign up → Get help | The story arrives pre-filled; she checks every answer. Sexual violence < 72h → **critical**, health countdown, nearest 24h One-Stop. She picks health + counselling + legal, chooses what each may see, keeps the voice note. |
| 4 | Health provider (laptop) | Portal (demo switcher → health) | Critical case pinned with countdown + live notification. Opens it: sees only consented fields; the access is logged. Accepts → contacted → completed; suggests shelter. |
| 5 | Her | My cases | Plan updates live. Accepts the shelter suggestion, turns legal to "later", removes a field from police consent, sees who opened her case. |
| 6 | Escalation | Portal → coordinator | Explain: a critical referral not accepted in 30 min moves to the next open 24h service (`select public.escalate_critical_referrals()` to show it live). Coordination stats. |
| 7 | Walk-in | Portal → frontline | Intake for a woman without a phone account; gives case code + link code. She links it from My cases. |
| 8 | Her | Know your rights | Ask in Amharic: "ባሌ ቢደበድበኝ ፍቺ መጠየቅ እችላለሁ?" → Amharic answer citing Criminal Code Art. 564. Ask something unmatched → legal aid + **Ask a lawyer** (code `Q-…`). |
| 9 | Lawyer (laptop) | Portal → Legal questions | Question arrives without a name; answers. Her bell shows "You have a reply"; answer on her page. |
| 10 | Her | Account | Delete account: cases unlinked, voice notes deleted. |

**Never** dial 991 or trigger SOS during a demo or test.

## 3. Deploy (Vercel)

1. Vercel → New project → import the repo, **Root directory `web`**, framework Next.js.
2. Environment variables (Production): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADDIS_AI_API_KEY`, `GROQ_API_KEY`, optional `GROQ_MODEL`, `RAG_SERVICE_URL` (when the Python service is deployed), `DEMO_MODE` (`true` only for the demo deployment). Do **not** add AfroMessage keys — the website never sends SMS.
3. Add the Vercel URL to Supabase Auth redirect URLs.
4. Revoke the Groq key that was committed in the first commit (`32642f6`) and use a new one.
5. Note: the rate limiter is in memory per server instance. Good enough for the demo; use a shared store (e.g. Upstash Redis) before a real launch.

## 4. Before a real launch (not done by the demo)

- **Native-speaker review** of `web/lib/i18n/locales/{am,om,ti}.json` (machine drafts made with `scripts/translate-dictionary.ts`) — safety text first: danger, 72 hours, consent, Quick Exit.
- **Legal partner review** of `web/lib/rights.ts` and `locales/rights.*.json` (article summaries are drafts).
- **Voice check** on real phones (Android Chrome, iPhone Safari) in all four languages, quiet room and with background noise.
- Under-18 flow agreed with a One-Stop Centre partner.
- Run the full demo 5 times in a row on a phone and a laptop.
