# Website build phases (`web/`)

The website is built on its own, separate from the mobile app. Read [SPEC.md](SPEC.md) first; this file is the website checklist.

**Decisions**
- Survivors **have an account**: full name, username, password (Supabase Auth). No email, for safety. They track their cases by logging in.
- Staff (social workers, providers, lawyers, admins) use the same login; their role comes from `profiles.role`.
- **No AfroMessage on the website.** Status updates show inside the site. The only emails are Supabase's neutral auth emails (confirm email, reset password). We never email anything about violence.
- The mobile SOS is not touched by this plan.
- **The website does everything the app does, except SOS:** Create referral, Assist bot, service directory and map, My cases, and Know your rights (including Ask a lawyer).
- **Voice everywhere it matters:** she can talk to the Assist bot and create a referral by telling her story with the microphone, in her language. She always sees and confirms the text before anything is sent.

**Stack:** Next.js 16 (App Router, TypeScript), Tailwind 4, shadcn/ui, `@supabase/supabase-js` + `@supabase/ssr`, Zod, react-hook-form, next-intl (en/am/om/ti), maplibre-gl + OpenFreeMap, an LLM through a server route for the Assist bot, browser `MediaRecorder` + Addis AI speech-to-text for voice.

---

## How the process works (social worker and legal view)

The website follows the standard GBV case management steps, so it matches how One-Stop Centres and the National GBV Case Management Guideline already work.

| Step | What happens | Where on the website |
|---|---|---|
| 1. Introduction & informed consent | She learns what SafeHer does, who will see what, and that she can stop at any time | About, the first step of Create referral |
| 2. Safety first | "Are you safe right now?" If not: emergency numbers + Quick Exit, before anything else | Create referral step 1, Assist bot |
| 3. Assessment | What happened, when, injuries, under 18? Only what is needed; she can skip questions | Create referral steps 2–4 |
| 4. Triage | Sexual violence < 72h → health CRITICAL with countdown; never "too late" | Result page, portal inbox |
| 5. Case action plan | She chooses her needs: health, counselling, legal, police, shelter, livelihood. Any order, can change later | Create referral step 5, My cases |
| 6. Consent to share | For each need, which information that service may see | Create referral step 6, My cases |
| 7. Referral & follow-up | Case manager confirms the plan; providers accept and update; overdue referrals are flagged | Portal |
| 8. Closure | Closed when she says her needs are met, or on her request. She can reopen | My cases, portal |

**Legal and ethical rules built into the site**
- Reporting to police is **her choice** (adult survivors). The site explains the option; it never pushes it.
- Under 18: no account. Show child-specific guidance and the nearest One-Stop Centre. Child cases follow the partner's child-protection protocol (roadmap).
- Informed consent in plain language, in her language, before anything is saved. She can withdraw consent at any time.
- Know-your-rights and the Assist bot always say "General information, not legal advice."
- Privacy notice: what is stored, who can see it, how long it is kept, and how to delete her account.
- Every staff view of a case is logged, and she can see the log.

---

## Site map and header

**Header (every page):**
`SafeHer logo` · **About** · **Services** (menu: One-Stop Centres, Health, Police, Counselling, Legal aid, Shelters, Women's associations) · **Know your rights** · **Assist bot** · **[Create referral]** (main button) · **Login** / **My cases** (when logged in) · language switcher · **Quick Exit** (always visible, also on mobile)

**Staff header (portal):** logo · Inbox · Intake · (Org / Stats by role) · profile menu · Quick Exit

| Route | Who | What |
|---|---|---|
| `/` | everyone | Home: what SafeHer is, 3 big actions (Create referral, Assist bot, Find services), "You are not alone" |
| `/about` | everyone | How it works (the 8 steps above, simply), principles (safety, confidentiality, respect, non-discrimination), privacy, partners, guideline alignment |
| `/services` | everyone | Directory + map, category tabs, "open now", "24h", "last verified" |
| `/services/[type]` | everyone | One category: `one-stop`, `health`, `police`, `counselling`, `legal`, `shelter`, `associations` |
| `/services/[type]/[id]` | everyone | One service: details, map, Call, Directions, Request help |
| `/rights` | everyone | Know your rights: topics, ask a question (text or voice), Ask a lawyer |
| `/rights/questions/[code]` | survivor | Her question to a lawyer and the answer |
| `/assist` | everyone | Assist bot full page (also a floating button on every page) |
| `/signup`, `/login`, `/forgot-password` | everyone | Survivors: username + password (staff: email). Signup asks full name, username, password, language, "I am 18 or older" |
| `/referral/new` | survivor | Create referral: guided steps |
| `/referral/[code]/result` | survivor | Triage result: countdown, nearest open facility, her plan |
| `/my-cases`, `/my-cases/[code]` | survivor | Her cases, plan, statuses, consent, access requests, access log, close/reopen |
| `/account` | survivor | Name, language, safe-contact preference, delete account |
| `/portal` | staff | Inbox, intake, case page, org, stats (by role) |
| `/privacy`, `/terms` | everyone | Privacy notice and terms |

---

## W0 — Foundation

- [ ] Install `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `react-hook-form`, `@hookform/resolvers`, `next-intl`; add the shadcn components we need (input, label, form, select, radio-group, checkbox, textarea, dialog, sheet, badge, tabs, table, sonner).
- [ ] `lib/supabase/{client,server,proxy}.ts` (browser client, server client with cookies, session refresh in `proxy.ts`).
- [ ] Clean `web/.env.example`: Supabase keys, LLM key, `DEMO_MODE`; AfroMessage marked as mobile-only.
- [ ] Theme: calm colours, large readable text, works in light and dark, mobile-first.
- [ ] `QuickExit` component: one click (or pressing Esc twice) → `location.replace` to a neutral site, clears the page from history.
- [ ] Root layout with the header, footer, Quick Exit and the floating Assist bot button.

**Done when:** the site runs, the header shows every link, and Quick Exit works on desktop and phone.

## W1 — Database (website tables)

- [ ] Migrations in `web/supabase/migrations/` for `profiles`, `organizations`, `services`, `reports`, `referrals`, `consents`, `access_requests`, `case_notes`, `case_events`, `access_log`, `legal_questions` (SPEC §5).
- [ ] Trigger: on sign-up, create `profiles` with role `survivor` and the full name from sign-up metadata. Roles can only be changed by `sysadmin`.
- [ ] RLS on every table:
  - survivor: own profile, own reports, referrals, consents and events, and the access log for her cases.
  - provider: referrals for own org; report fields only through `get_case_for_staff()` (consent-filtered + logged).
  - case_manager: assigned cases.
  - org_admin: own org's staff and services.
  - coordinator: stats views only.
- [ ] Seed: services from `docs/services.json`, organisations, one test account per staff role (credentials in a seed file, not in chat).

**Done when:** logged in as a survivor you see only your own case; as a provider you see only consented fields; as the coordinator you see no case.

## W1.5 — Realtime notifications (Supabase Realtime)

When something happens on a case, the right people are told immediately inside the website.

| Event | Who gets notified |
|---|---|
| New case created (website, walk-in or mobile) | All case managers; critical cases are marked urgent |
| Referral sent to a service | Staff of that service's organisation + the case manager |
| Referral status changes (accepted, contacted, completed, not reached) | The survivor + the case manager |
| Provider suggests a need | The survivor + the case manager |
| Provider requests access to a case | The survivor |
| Access request approved or denied | The staff member who asked |
| Critical referral escalated | The new organisation + the case manager |

- [ ] `notifications` table: `recipient_id`, `type`, `report_id`, `urgent`, `read_at`, `created_at`. **No story text, names or abuse type**; the text is built from `type` in her language.
- [ ] Database triggers create notifications on `reports`, `referrals` and `access_requests` changes, so every door (website, portal, mobile API) notifies the same way.
- [ ] `notifications` is added to the Supabase Realtime publication; RLS lets each person read only their own.
- [ ] Bell icon in the header with an unread count; a toast pops up when a new one arrives; click opens the case.
- [ ] Portal inbox also updates live when cases and referrals change.
- [ ] **Staff only:** optional browser notification and sound for urgent cases.
- [ ] **Survivors:** only inside the website, with neutral text ("You have an update on your case"). No browser pop-ups and no emails, because someone else may see her screen.

**Done when:** a survivor creates a critical case in one browser and the case manager, logged in another browser, sees the urgent notification within a couple of seconds without refreshing.

## W2 — Public pages

- [ ] Home `/` with the three main actions and a short "how it works".
- [ ] About `/about`: how it works, principles, privacy in plain words, partners, guideline alignment.
- [ ] Services `/services`: list + map with category tabs, search, "open now" and "24h" filters, sorted by distance if she shares her location (never stored).
- [ ] Categories, each with its own page and a one-line explanation of what they do for her:

  | Category | `service_type` | Examples |
  |---|---|---|
  | One-Stop Centres | `one_stop` | Hospital-based centres with health, police, legal and counselling in one place |
  | Health | `health` | Hospitals and health centres offering post-rape care (PEP, emergency contraception) |
  | Police | `police` | Police stations with Women and Children Protection units |
  | Counselling | `psychosocial` | Counselling and psychosocial support centres |
  | Legal aid | `legal` | Free legal aid centres, women lawyers' associations, university legal aid clinics |
  | Shelters | `shelter` | Safe houses and rehabilitation centres |
  | Women's associations | `association` | Women's associations and community groups offering support and livelihood help |

- [ ] Service card: name, category badge, address, phone, hours, open now / 24h, languages spoken, "last verified", **Call**, **Directions** (Google Maps link), **Request help** (logged in: adds this service to a new or existing case, with consent).
- [ ] Service detail page with a small map.
- [ ] Data: 20–30 checked services in Addis Ababa in `docs/services.json`, seeded into `services`; at least 2 per category.
- [ ] Privacy `/privacy` and Terms `/terms`.
- [ ] All text in `messages/{en,am,om,ti}.json`; English first, other languages checked by native speakers.

**Done when:** a visitor can read About, open each category (One-Stop, Health, Police, Counselling, Legal aid, Shelters, Women's associations), and find the nearest open 24h facility without logging in.

## W3 — Accounts

- [ ] Sign up: full name, username, password, language, "I am 18 or older" (if not: show the under-18 guidance page instead).
- [ ] A short note at sign-up: "You can use any email, including a new one only you know."
- [ ] Log in, log out, forgot password (Supabase emails only).
- [ ] `/account`: edit name and language, safe-contact preference, delete account (deletes her cases after a confirmation).
- [ ] Route guard in `proxy.ts`: survivor pages need a login; `/portal/*` needs a staff role; wrong role → redirect.

**Done when:** a new survivor can sign up, log in, and is kept out of `/portal`; a staff account lands on `/portal`.

## W3.5 — Voice input (shared component)

Used by the Assist bot (W6) and Create referral (W4).

- [ ] `VoiceRecorder` component: big mic button, hold-or-tap to record, visible "recording" indicator and timer, Stop, Discard. Max 3 minutes per recording.
- [ ] Records in the browser with `MediaRecorder` (webm/opus); audio is kept in memory only, never saved to the device.
- [ ] `POST /api/stt` (server): sends the audio to speech-to-text and returns text. Amharic and Afaan Oromo → Addis AI. English and Tigrinya → test what Addis AI supports first; if not supported, use a fallback speech-to-text model or show "please type" for that language.
- [ ] She sees the transcript in an editable box: **Use this text** / **Record again** / **Type instead**. Nothing is sent to the bot or the case until she confirms.
- [x] **Saved with her case:** when she sends the referral, each recording she confirmed is uploaded to the private `voice-notes` bucket, and `voice_notes` stores the transcript in the language she spoke plus an English machine translation for staff (Addis AI for Amharic and Afaan Oromo, Groq for Tigrinya; left empty if it fails) (`POST /api/voice/upload`, migration 5). Nothing is uploaded before she presses Send; on the review step she can choose "Don’t save recordings". Staff see recordings only when they see the whole case or she let that service see "your own words". Deleting her account deletes the files.
- [ ] Quick Exit while recording stops the mic and throws the audio away.
- [ ] Microphone permission explained before the browser asks; works on Chrome for Android and desktop. If the mic is blocked or unsupported, typing is always available.
- [x] Privacy notice and the mic explanation say the recording, its text and an English translation are saved privately with her case.
- [ ] Optional (if time): the Assist bot reads its replies aloud (text-to-speech) with a speaker button.

**Done when:** an Amharic recording comes back as editable Amharic text on a phone browser within a few seconds, and after she sends the case the audio is in `voice-notes` and `voice_notes` holds the Amharic text and its English translation.

## W4 — Create referral (guided intake)

**Two ways to start:**
- **Tell your story by voice:** she presses the mic and tells what happened in her own words. The transcript goes to `POST /api/referral/extract`, where the LLM fills in the steps it can: type, when, injured, needs she mentioned, description. She then goes through the same steps below, already pre-filled, and confirms or changes each one. The AI never fills in consent (step 7) and never submits for her.
- **Answer step by step:** the questions below. Every text question also has a mic button.

One question per screen, a progress bar, Back on every step, "skip" where possible, Quick Exit always visible. The draft is kept only in memory until she submits.

1. **Before we start**: what happens next, who can see what, "you can stop any time". [Continue]
2. **Are you safe right now?** No → emergency numbers, nearest shelter/police, Quick Exit; she can continue later.
3. **What happened?** Physical, sexual, emotional, economic, online (multi-select, simple words, no details required).
4. **When did it happen?** Today / Yesterday / 2–3 days ago / Longer ago / I don't remember.
5. **Are you hurt? Do you need a doctor?** Yes / No / Not sure.
6. **What help do you want?** Health, counselling, legal advice, report to police, safe shelter, livelihood support. Each with one line explaining it. Police is clearly optional.
7. **Who can see what?** For each chosen need, tick what that service can see (what happened, when, injuries, your description, your name).
8. **Tell us more (optional)**: description in her own words.
9. **How can we reach you safely?** In the site only / email is OK. Safe times (optional).
10. **Review and send**: summary, edit links, consent statement, [Send].

After sending: triage runs on the server → `/referral/[code]/result`:
- Case code `SS-4821-KQ`.
- If critical: 72h countdown, the health message, the nearest open 24h facility with Call and Directions.
- Her plan: each need with status "Sent".

**Done when:** a story told by voice in Amharic pre-fills type, when and needs correctly for her to confirm, and "sexual, last night, wants health + legal" shows the CRITICAL countdown, and the case appears in the case manager's inbox with health consented to injuries and legal consented to the timeline.

## W5 — My cases

- [x] `/my-cases`: list of her cases with priority and status.
- [x] `/my-cases/[code]`: plan (each need: status, service, last update), turn needs on / later / off, add a need.
- [x] Consent per need: change or withdraw.
- [x] Access requests from providers: approve or deny.
- [x] "Who opened my case": the access log.
- [x] Timeline of updates (no story text in it).
- [x] Link a walk-in case: case code + link code from staff.
- [x] Close or reopen a case.

Built: `/my-cases` list + link form, `/my-cases/[code]` (plan with Now / Later / Stop and accept/decline suggestions, add help, consent editor, access requests, who opened my case, timeline, voice recordings with English translation, close/reopen). Writes are server actions that check the case is hers; the page refreshes live through Realtime. Walk-in link codes are stored as a SHA-256 hash (`lib/link-code.ts`, for the W7 intake).

**Done when:** she turns on legal aid "later → now" and the case manager sees it immediately (Realtime).

## W6 — Assist bot

- [x] Floating button on every page + full page `/assist`.
- [x] Server route `POST /api/assist` (LLM key server-side only), replies in her chosen language.
- [ ] **Talk by voice:** mic button next to the text box (W3.5). She records, checks the transcript, and sends it as her message. Optional speaker button to hear the reply.
- [x] When she has told her story in the chat, the bot offers "Create a referral from this"; it opens W4 pre-filled from the conversation for her to confirm.
- [x] Trauma-informed system prompt: believes her, never blames, asks "are you safe now?" first, explains options (health, counselling, legal, police, shelter), mentions the 72h health window when relevant, never gives legal or medical advice beyond general information, always offers a human service.
- [x] Danger words → shows emergency numbers and Quick Exit immediately.
- [x] Buttons in replies: "Create referral" (pre-fills the steps she already answered), "Find services", "Talk to a person".
- [x] Nothing is saved unless she turns the chat into a referral. No chat history in the browser.

Built: public `/assist` (no account needed; `/api/assist` and `/api/stt` are rate-limited per visitor). Amharic and Afaan Oromo replies come from Addis AI, English and Tigrinya from Groq, each falling back to the other. Danger words (`lib/danger.ts`, four languages) show 991, shelters and Quick Exit before the reply arrives, and make the model put safety first. "Create a referral from this" hands her words to Get help through sessionStorage, read once and deleted; Get help then pre-fills the steps. The chat lives only in page memory. Not done: the speaker button (text-to-speech); browsers have no Amharic voice.

**Done when:** "ባለቤቴ ይደበድበኛል" spoken into the mic gets a calm Amharic reply with options, and "Create referral" opens with the type already filled in.

## W6.5 — Know your rights

- [x] `/rights` topics page in simple words: types of violence under Ethiopian law, your rights in marriage and divorce, protection, reporting to police (your choice), what happens at court, free legal aid.
- [x] Ask a question by text or voice (W3.5) → `POST /api/rights/ask` → the Python RAG service. The answer is in her language, cites the law and article, and ends with "General information, not legal advice."
- [x] Danger words → emergency numbers and Quick Exit first.
- [x] No good match → nearby free legal aid (from Services) and **Ask a lawyer**.
- [x] Ask a lawyer: question saved in `legal_questions` with a code; no name shown to the lawyer; phone numbers and names removed from the text. Logged-in survivors see the answer in `/rights/questions/[code]` and in My cases.
- [x] Portal: legal questions inbox for `provider` with `service_type = legal`.
- [x] If the RAG service is not ready yet, the topics page and Ask a lawyer still work.

Built: `/rights` topics with draft article summaries (`lib/rights.ts`, marked for legal-partner review). `POST /api/rights/ask` checks danger words first, then the Python RAG (`RAG_SERVICE_URL/ask`), then a built-in answerer that may only cite the vetted article list (citations come from our list, never from the model; Amharic/Afaan Oromo via Addis AI). No match → legal aid services + Ask a lawyer. Ask a lawyer needs a survivor login; contact details and "my name is …" are removed; code `Q-XXXXXX`. Answers at `/rights/questions/[code]` and in My cases. Lawyer inbox `/portal/questions` (provider with service type legal) with Realtime. Migration 7: notification types, triggers both ways, Realtime.

**Done when:** an Amharic question (typed or spoken) gets an Amharic answer with the article cited, and an unmatched question reaches the lawyer inbox and the answer shows on her page.

## W7 — Portal (staff)

- [x] `/portal` inbox: sorted by priority then due time; critical cases pinned with a live countdown; overdue and escalated badges; Realtime.
- [x] `/portal/cases/[code]`: consent-filtered fields, plan, referral status buttons (accept → contacted → completed / not reached), forward to another service, suggest a need, own-org notes, timeline.
- [x] `/portal/intake`: walk-in intake with the same steps as W4; gives her a case code + link code.
- [x] "Open by case code" → access request she approves.
- [x] `/portal/org` (org_admin): staff, service hours, open 24h.
- [x] `/portal/stats` (coordinator): referrals sent vs completed, time to health care, overdue by service; mark services verified.
- [x] Escalation: a critical referral not accepted in 30 minutes goes to the next nearest open facility (Supabase cron).
- [x] Demo role switcher, only when `DEMO_MODE=true`.

Built: role-aware portal shell (inbox for everyone, intake for frontline / case manager, organisation for org_admin, coordination for coordinator; sysadmin sees all). Case view goes through `get_case_for_staff` with the staff member's own session, so consent filtering and the access log happen in the database; organisation staff see only their own part of the plan. Lists and writes use the service key after the same checks as the RLS policies. Escalation: migration 6 (`escalate_critical_referrals()`, pg_cron every 5 min). Demo switcher signs in as the seeded `@safeher.test` accounts and only works when `DEMO_MODE=true`.

**Done when:** the health provider accepts and completes the demo referral, suggests counselling, and she sees it in My cases.

## W8 — Finish

- [ ] Translations checked; every page in all four languages. *Machine drafts done for every string (`web/lib/i18n/locales/`); native-speaker check still needed.*
- [x] Accessibility: keyboard navigation, screen-reader labels, contrast, large tap targets.
- [x] Privacy check: no story text in logs, page titles or URLs; nothing sensitive in localStorage; no audio left on the server after transcription unless attached as evidence.
- [ ] Voice check: record in all four languages on a real phone browser, in a quiet room and with background noise. *(needs real phones)*
- [x] Demo seed data and a rehearsed demo flow (SPEC §3). *Script in [WEBSITE_DEMO.md](WEBSITE_DEMO.md); rehearsal needs the migrations applied.*
- [ ] Deploy to Vercel with Supabase production keys. *Steps in [WEBSITE_DEMO.md](WEBSITE_DEMO.md) §3.*

Built:
- **Translations:** `web/scripts/translate-dictionary.ts` drafts every UI string and the Know-your-rights topics. Amharic and Afaan Oromo go through Addis AI, Tigrinya through Groq. Hand-written strings in `dictionaries.ts` always win.
  - A translation is rejected (and English shown instead) if it loses a `{placeholder}`, comes out in the wrong script, or drops a required safety word (`lib/glossary.ts`). For example, "rape" must stay rape, never "beating".
  - The same glossary check guards Amharic and Afaan Oromo answers from the built-in rights answerer.
- **Accessibility:** axe-core reports no violations on the public pages in light and dark mode.
  - Brand, secondary, mint, peach and SOS colours were darkened to WCAG AA (4.5:1).
  - Accent buttons use a text colour that adapts to the theme.
  - Added a skip link, a visible focus ring on the language select, and 44px footer links.
  - Fixed the service-card heading level and a duplicate map landmark.
- **Privacy:**
  - Logs carry only error codes.
  - New security headers: `Referrer-Policy: no-referrer` (case codes never leak to maps or phone apps), `X-Frame-Options: DENY`, `nosniff`, and a Permissions-Policy.
  - Private pages (my-cases, portal, referral, account, questions) are `no-store` and `noindex`.
  - The Assist → referral and Ask-a-lawyer → login hand-overs expire after 30 minutes (`lib/handoff.ts`).

**Done when:** the full demo runs 5 times in a row on a phone browser and a laptop.

---

## Build order

W0 → W1 → W1.5 → W3 → W2 → W3.5 → W4 → W5 → W7 → W6 → W6.5 → W8. Accounts and the database come before the forms because every form needs a logged-in user. Voice input is built once and reused by Create referral and the Assist bot. The Assist bot comes late because it pre-fills W4.
