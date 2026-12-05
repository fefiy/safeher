# SafeHer (Silent Shield) — MVP Specification

**Team:** SafeHer · **Hackathon:** BRUH-Enat 2026 · **Track:** 1 — Reporting GBV & Accessing Support

**Pitch:** *Tell your story once. SafeHer gets you to the right help safely, and makes sure the referral actually happens.*

SafeHer (Silent Shield) is an Android app, a public website and a role-based provider portal. Women in Ethiopia use it to report abuse confidentially and get guided to the right support in their own language. It triages urgent needs, such as health care within 72 hours after sexual violence. Providers use it to coordinate consent-based referrals, so she does not have to repeat her story. It is aligned with Ethiopia's National GBV Case Management Guideline (Sept 2025).

---

## 1. Users and roles

| Role | Who | Access |
|---|---|---|
| `survivor` | Woman (Addis Ababa for the prototype; `en`, `am`, `om`, `ti`) | **Account with name, username and password** (Supabase Auth) to create and track her cases. No email or phone is asked for: an inbox may be read by the abuser, and auth emails would reveal the account. The username maps to `<username>@users.safeher.invalid` (undeliverable), created server-side by `POST /api/auth/register` with the email pre-confirmed, so no email is ever sent; no password reset by email. The mobile app keeps phone OTP for SOS |
| `trusted_contact` | Family member or friend she chose | Tracking link `/t/[token]` only |
| `frontline` | Health extension worker, police desk, teacher | Staff login. Creates a case or referral on her behalf, with her consent |
| `case_manager` | Social worker at a One-Stop Centre | Staff login. Owns the case plan |
| `provider` | Nurse/doctor, counsellor, lawyer, shelter staff, police investigator | Staff login, tied to one `org` and one `service_type` |
| `org_admin` | Head of a clinic or legal aid office | Staff login. Manages the organisation's staff and service details |
| `coordinator` | Women's affairs bureau / UN Women monitoring | Staff login. **Anonymous statistics only**, plus verifying the service directory |
| `sysadmin` | SafeHer team | Staff login |

**Platform:** Android app (React Native CLI, no Expo) + website (Next.js). iOS is on the roadmap (it blocks automatic SMS and background services).

---

## 2. Track 1 coverage

| Track 1 requirement / UN Women challenge | Covered by |
|---|---|
| Secure, confidential reporting | M1, M2, M4 |
| Connect survivors to legal, health, psychosocial and protection services | M3, M4, M5, M8 |
| AI assistant guiding where and how to seek help | M7, M11 |
| Survivor safety protocols | M0, M2 (72h triage), M9 |
| Weak coordination, repeated disclosure, no referral follow-up | M3, M4, M5, M10 |
| Outdated service directories, frontline workers unsure where to refer | M8, M10 |
| Rural and digitally excluded women | M12 |
| Mobile / web / USSD prototype | Android app + website + USSD simulator |

---

## 3. MVP features

### M0. Safety design (app + website)
- Quick Exit button on every screen: the app closes instantly; the website replaces itself with a neutral page.
- No traces: no history, gallery files or notifications. Local secrets are encrypted (`react-native-encrypted-storage`). She can delete everything.
- The public website looks neutral at first glance and works without install or login.
- Auto-lock after 1 minute of inactivity.
- Camouflage: on the phone the app shows as **Notes** with a notepad icon (inside it still says SafeHer).
- Danger panels show **police 991 and the free helpline 7711** together. The Assist bot is labelled "AI assistant — not a person".
- Staff two-step sign-in for `/portal` and `/dashboard`: after the password, a 6-digit code sent to their email (Supabase Auth email OTP) sets a signed 12-hour cookie, checked in page guards, server actions and staff API routes. Off with `STAFF_MFA=off` and in the demo modes. In development (`npm run dev`) the code `000000` always works; never in production.
- Retention limits (`apply_retention()` + `GET /api/cron/retention`, daily): SOS locations and unused SOS audio 90 days after the alert, read notifications 30 days, access log and anonymous lawyer questions 1 year. Cases stay until she deletes them.
- `/journey`: the six stages of the survivor's journey (recognition, safety, healing, justice, work and money, advocacy), each linked to services.

### M1. Case creation from any door
- One case shape and one case code, whichever door it comes through:
  - **Self-report** (app, website, USSD)
  - **AI guide** (the chat becomes a draft report she reviews)
  - **SOS** (the alert becomes a draft report afterwards)
  - **Walk-in / staff intake** (`frontline`, `case_manager` or `provider` creates the case with her)
- Linked to her account (name visible only to staff she consents to). Fields: abuse type (`physical`, `sexual`, `emotional`, `economic`, `online`), **when it happened (required)**, where (optional), description, photo/audio evidence.
- Quick choices for "when": *Today / Yesterday / 2–3 days ago / Longer ago / I don't remember*.
- Voice report in Amharic or Afaan Oromo, transcribed by Addis AI; she reviews the text before sending.
- Evidence is stored encrypted in the private `evidence` bucket, never in her gallery.
- Consent choice: `record_only` ("Only record it") or `want_help` ("I want help").
- Case code (e.g. `SS-4821-KQ`) used as a reference number. She tracks every case by logging in; no PIN needed.
- Staff walk-in intake can create a case for a woman without an account; she can link it to her account later with the case code and a one-time link code the staff gives her.

### M2. Triage and priority
- Runs automatically when a case is created, and again when a provider updates it.
- Rules (they set **priority**, never a fixed order):

  | Condition | Result |
  |---|---|
  | In danger now | SOS and the shelter option shown at the top |
  | `sexual` and < 72h since incident (or "I don't remember") | `health` need = `critical`, `health_deadline = occurred_at + 72h`, countdown shown |
  | Injured | `health` need = `high` |
  | Otherwise | `normal`; she chooses |

- She sees plain-language health information: *"Free medicine to protect you from HIV and pregnancy works best within 72 hours. About 51 hours left."* It shows the nearest open 24h health facility / One-Stop Centre with **Call** and **Directions**.
- After 72h: still recommend health care. Never say "too late".
- `record_only` cases still show the health information; no referral is sent without consent.
- Under 18: a separate flow agreed with a One-Stop Centre partner (consent and reporting rules differ).

### M3. Flexible case plan
- The plan is a **list of needs**, not a fixed sequence: `health`, `psychosocial`, `legal`, `police`, `protection`, `shelter`, `livelihood`.
- Each need has its own referral, priority and status. Referrals can run **in parallel**.
- She (or the case manager with her) can add, skip, pause or reorder needs at any time. "No" or "later" stays visible so she can turn it on later.
- Providers can **suggest** a new need (e.g. the counsellor suggests shelter); it becomes active once she or the case manager confirms.
- Critical needs are a strong recommendation, not a block.
- Every change is recorded on the case timeline (`case_events`), with no story text.

### M4. Consent-based referral ("tell once")
- For each need, she chooses which parts of her report are shared (e.g. health sees injury details; legal sees the timeline).
- A provider sees a case only when a referral to their organisation exists. For a walk-in with an existing case, the provider enters the case code and sends an access request; she approves it from her account. They see only the fields consented for their need.
- Providers can forward a referral to another service; the consented packet travels with it.
- She can revoke consent at any time.
- Every view is logged (`access_log`); she can see who opened her case and when.

### M5. Referral tracking and escalation
- Referral status: `suggested` → `sent` → `accepted` → `contacted` → `completed`, plus `declined`, `paused` and `not_reached`.
- Time-critical referrals have a `due_at`. If a critical referral is not accepted within 30 minutes, it escalates to the next nearest facility or an on-call case manager.
- Overdue referrals are flagged in the portal.
- She sees her plan and the progress of each referral on `/my-cases` after logging in.

### M6. Role-based provider portal (web)
- Staff login (Supabase Auth); role and organisation come from `profiles`.
- Permissions:

  | Action | survivor | frontline | case_manager | provider | org_admin | coordinator |
  |---|:-:|:-:|:-:|:-:|:-:|:-:|
  | Create a case | ✅ | ✅ with consent | ✅ | ✅ walk-in | — | — |
  | See her story | own | until hand-off | consented parts | consented fields for own need | — | ❌ |
  | Change needs in the plan | ✅ | — | ✅ with her | suggest | — | — |
  | Send / forward referral | request help | ✅ | ✅ | ✅ | — | — |
  | Update referral status | — | — | ✅ | own org | — | — |
  | Private notes | — | — | ✅ | own org only | — | — |
  | Manage staff and service details | — | — | — | — | own org | — |
  | Verify service directory | — | — | — | — | — | ✅ |
  | Statistics | — | — | own cases | own org | own org | all, anonymous |

- Inbox sorted by priority, then `due_at`, with a countdown on critical cases.
- Enforced in the database with Supabase RLS, not only in the UI. Next.js middleware redirects anyone opening a page their role can't use.
- **Demo mode:** a seeded test login per role plus a role switcher, shown only when `DEMO_MODE=true`.

### M7. AI help guide
- Chat or voice in `en`, `am`, `om`, `ti`.
- Asks gently: Are you safe now? Are you hurt? When did it happen? What help do you need?
- Hands off to M2 triage and M3 needs; offers to turn the chat into a report.
- Never blames, never acts as a counsellor, always offers a human service, and goes straight to SOS on any sign of danger.

### M8. Service directory and map
- Map (MapLibre + OpenFreeMap) of 20–30 checked services in Addis Ababa, grouped by organisation.
- Each service: name, type, address, phone, hours, **open 24h**, **open now**, **last verified** date.
- **Call**, **Directions** (Google Maps link) and **Request help** (with consent).
- `org_admin` edits hours; `coordinator` marks a service as verified.

### M9. Emergency SOS (mobile app — unchanged)
- **Main triggers:** SOS button (hold 3 seconds) and power button pressed 3 times within 2 seconds (screen on/off broadcasts).
- **Additional trigger:** secret code word spoken in her voice (on-device `sherpa-onnx` Silero VAD + speaker verification + MFCC/DTW).
- 5-second silent cancel window (PIN); phone stays completely silent (no sound, vibration, or visible screen).
- SMS from her phone with a Google Maps link (works offline): *"You will receive a silent call. Stay quiet and listen. Do not call back."*
- AfroMessage SMS from the server with a live-tracking link `/t/[token]`.
- Silent open-line call to contact 1, then 2 and 3 if unanswered (speakerphone off, `STREAM_VOICE_CALL` minimum).
- Hidden audio recording (15-second chunks) and location every 30 seconds, uploaded to Supabase.
- "I'm safe" (PIN) ends the alert and notifies contacts.
- The recording automatically becomes a draft report in M1.
- **Safety rule:** Never test with `991` — always use a teammate's number.

### M10. Coordinator statistics (anonymous)
- Referrals sent vs completed, time from report to health care, overdue referrals, and needs by type.
- No names, no story text, and no small groups that could identify a person.

### M11. Know your rights (small RAG)
- She asks a legal question; the answer comes from Ethiopian law, with the article cited.
- **Knowledge (MVP):** ~30 key articles from the Criminal Code (Proclamation 414/2004) and Revised Family Code (213/2000), plus lawyer-approved notes ranked first.
- Answers only from retrieved articles; never guesses outcomes; danger → SOS first; ends with "General information, not legal advice."
- Low match → nearby free legal aid, or **Ask a lawyer anonymously** (`Q-7315`, answered by a `provider` with `service_type = legal`).

### M12. Basic-phone channel (USSD/SMS simulator)
- Menu: *1 Get help · 2 Check my case · 3 Nearest service · 4 Health within 72h info*.
- "Get help" creates a minimal case (type + when) and runs M2 triage.
- A web simulator is enough for the demo.

### Roadmap (not in the MVP)
- Calculator disguise, iOS app, more regions, interactive voice response (IVR).
- Accounts for girls under 18 (needs a partner-agreed child protection protocol).

### Demo flow (about 3 minutes)
1. A survivor signs up on the website, talks to the Assist bot in Amharic, then uses Create referral: sexual violence last night, "I want help".
2. Triage shows the 72h countdown and the nearest open One-Stop Centre. She gets case code `SS-4821-KQ`.
3. Portal as `case_manager`: the case is pinned as CRITICAL. She consented to share injury details with health and the timeline with legal.
4. Portal as health `provider`: sees the referral to their facility, only the health fields, and marks it accepted → completed. Suggests psychosocial.
5. The survivor logs in to My cases, sees her plan, and turns on legal aid "later".
6. Portal as `coordinator`: the anonymous statistics update.
7. Quick SOS + USSD simulator.

---

## 4. Tech stack and architecture

- **Mobile app:** React Native CLI (bare, TypeScript, Android only, no Expo) + NativeWind (Tailwind CSS) + Kotlin native modules (`SosService`, `SmsManager`, silent call, `FusedLocationProviderClient`, `AudioRecord`, `sherpa-onnx`).
- **Website:** Supabase Auth username + password for survivors, email + password for staff. **No AfroMessage on the website**; status updates are shown inside the site, and emails are only Supabase's neutral auth emails.
- **Website + portal + API:** Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui).
- **Main DB & storage:** Supabase (PostgreSQL + PostGIS, private `evidence` Storage bucket, Realtime, Auth, RLS).
- **Legal RAG service:** Python + FastAPI + Neon PostgreSQL (`pgvector`) + `BAAI/bge-m3` + Groq LLM.
- **External APIs:** AfroMessage (SMS/OTP), Addis AI (Amharic & Afaan Oromo STT), OpenFreeMap + MapLibre.

```text
Android app ──┐   (SOS SMS goes directly from the phone, offline)
Website ──────┼──► Next.js API (Vercel) ──► Supabase (cases, referrals, consents, events, files, realtime)
USSD sim ─────┘                       ──► AfroMessage (SMS/OTP)
                                      ──► Addis AI (speech-to-text)
                                      └──► Python RAG ──► Neon pgvector ──► Groq LLM
Provider portal (Next.js, role-based) ◄── Supabase Realtime
```

### Website routes

```text
/                    public landing + Quick Exit
/about               what SafeHer is, how it works, principles, privacy
/services            service directory and map                            (public)
/assist              Assist bot (also a floating button on every page)    (public)
/signup, /login      survivor account (name, username, password)
/referral/new        Create referral: guided intake                       (survivor, logged in)
/my-cases            her cases, plan, consent, access log                 (survivor, logged in)
/t/[token]           live tracking                                        (trusted_contact)
/ussd                USSD simulator                                       (demo)
/journey             survivor's journey: six stages and where to get help   (public)
/mfa                 staff email code                                     (staff)
/portal/login        staff login
/portal/intake       create a case for someone, find a service            (frontline)
/portal/cases        inbox by priority + due time                         (case_manager, provider)
/portal/cases/[id]   case plan, referrals, timeline (consent-filtered)
/portal/org          staff, service hours                                 (org_admin)
/portal/stats        anonymous statistics                                 (coordinator)
/portal/admin        technical admin                                      (sysadmin)
```

---

## 5. Data model

### Supabase (PostgreSQL + PostGIS, RLS enabled on every table)

> **Shared with mobile:** `reports`, `services`, `referrals` and `legal_questions` already exist from the mobile backend. The website migrations in `web/supabase/migrations/` only **extend** them (new columns, extra enum values in `service_category` and `case_status`); mobile columns such as `abuse_type`, `urgency`, `lat`/`lng`, `category` and `user_id` stay as they are. Service type is stored in `services.category`. Triage (`priority`, `health_deadline`) runs as a database trigger on `reports`, so every door gets it.

| Table | Key fields |
|---|---|
| `profiles` | `id` (= `auth.users.id`), `full_name`, `role` (`survivor`/`frontline`/`case_manager`/`provider`/`org_admin`/`coordinator`/`sysadmin`), `org_id` (staff), `service_type` (provider), `language`, `safe_contact` (`in_app_only`/`email_ok`), `created_at` |
| `users` | `id`, `phone` (verified), `name`, `language`, `pin_hash`, `created_at` (mobile SOS accounts) |
| `trusted_contacts` | `id`, `user_id`, `name`, `phone`, `order` (1–3), `confirmed` |
| `alerts` | `id`, `user_id`, `trigger` (`button`/`power`/`codeword`), `status` (`active`/`safe`/`closed`), `started_at`, `ended_at`, `tracking_token` |
| `alert_locations` | `id`, `alert_id`, `location` (`geography(Point, 4326)`), `recorded_at` |
| `recordings` | `id`, `alert_id`, `report_id`, `file_path`, `chunk_no`, `transcript`, `language` |
| `access_requests` | `id`, `report_id`, `staff_id`, `need`, `status` (`pending`/`approved`/`denied`), `created_at` |
| `reports` | `id`, `case_code`, `survivor_id` (→ `profiles`, nullable only for walk-in until linked), `link_code_hash`, `source` (`self`/`guide`/`sos`/`staff`/`ussd`), `abuse_type`, `description`, `occurred_at`, `occurred_unknown`, `location`, `injured`, `in_danger`, `is_minor`, `consent` (`record_only`/`want_help`), `priority` (`critical`/`high`/`normal`), `health_deadline`, `case_manager_id`, `status` (`open`/`closed`) |
| `evidence` | `id`, `report_id`, `file_path`, `kind` (`photo`/`audio`), `transcript` |
| `voice_notes` | `id`, `report_id`, `survivor_id`, `storage_path` (private bucket `voice-notes`), `language`, `transcript` (her language), `transcript_en` (English translation), `duration_seconds`, `source` |
| `organizations` | `id`, `name`, `type`, `region` |
| `services` | `id`, `org_id`, `name`, `service_type` (`one_stop`/`health`/`psychosocial`/`legal`/`police`/`protection`/`shelter`/`association`/`livelihood`), `address`, `phone`, `hours`, `open_24h`, `last_verified_at`, `location` (`geography(Point, 4326)`) |
| `referrals` | `id`, `report_id`, `need`, `service_id`, `priority`, `status` (`suggested`/`sent`/`accepted`/`contacted`/`completed`/`declined`/`paused`/`not_reached`), `due_at`, `escalated`, `added_by` (`survivor`/`triage`/`staff`), `forwarded_from`, `updated_at` |
| `consents` | `id`, `report_id`, `need`, `fields[]`, `granted_at`, `revoked_at` |
| `case_notes` | `id`, `report_id`, `org_id`, `staff_id`, `body`, `created_at` (visible to own org only) |
| `case_events` | `id`, `report_id`, `actor` (`survivor`/`staff:<id>`/`system`), `type`, `data` (no story text), `at` |
| `access_log` | `id`, `staff_id`, `report_id`, `action`, `at` |
| `legal_questions` | `id`, `code`, `language`, `question`, `ai_answer`, `status`, `lawyer_answer`, `answered_by` (no `user_id`) |

### Neon (`pgvector`)

| Table | Key fields |
|---|---|
| `law_chunks` | `source` (`law`/`lawyer_note`), `law_name`, `article`, `title`, `language`, `content`, `version`, `approved`, `embedding vector(1024)`, `search_tsv` |

---

## 6. Main API endpoints

- `GET /api/health` (connectivity test for mobile/web)
- `POST /api/auth/otp`, `POST /api/auth/verify`
- `POST /api/contacts`, `GET /api/contacts/confirm/:token` (link in the "you were added" SMS)
- `POST /api/alerts`, `POST /api/alerts/:id/location`, `POST /api/alerts/:id/audio`, `POST /api/alerts/:id/safe`
- Phone-first SMS: the app sends `smsFromPhone: true` (on `POST /api/contacts`, `POST /api/alerts`, `POST /api/alerts/:id/safe`) when it can text from her SIM; the server then does not use AfroMessage, and numbers the SIM could not reach go to `POST /api/contacts/sms-fallback` / `POST /api/alerts/:id/sms-fallback` `{ phones }`. AfroMessage only reaches approved numbers during its beta.
- `POST /api/reports`, `GET /api/reports/:caseCode`
- `POST /api/evidence` (multipart `file` → `{ path }` in the private `evidence` bucket; used for report photos)
- `GET /api/services/nearby?lat=&lng=&category=`, `POST /api/referrals` (by `reportId` or `caseCode`), `PATCH /api/referrals/:id`
- `POST /api/stt` (multipart `file`+`language`, or `audio`+`lang` from the website), `POST /api/guide`, `POST /api/rights/ask`, `POST /api/rights/questions`, `GET /api/rights/questions/:key`
- **Website** (survivor accounts with Supabase Auth email + password; see [WEBSITE_PHASES.md](WEBSITE_PHASES.md)): Create referral, My cases (plan, consent, access requests, walk-in link), the `/portal` staff pages and Ask a lawyer run as server actions with the same checks as RLS, plus `POST /api/assist`, `POST /api/referral/extract`, `POST /api/voice/upload`, `POST /api/account/delete`.
- `POST /api/stt`, `POST /api/guide`
- `POST /api/rights/ask`, `POST /api/rights/questions`, `GET /api/rights/questions/:code`, `PATCH /api/rights/questions/:id`

---

## 7. Environment variables

### `web/.env.example`
- `SUPABASE_URL` (public)
- `SUPABASE_ANON_KEY` (public)
- `SUPABASE_SERVICE_ROLE_KEY` (secret, server only)
- `AFROMESSAGE_TOKEN`, `AFROMESSAGE_IDENTIFIER_ID`, `AFROMESSAGE_SENDER` (secret; used only by mobile SOS / OTP endpoints, never by website pages)
- `ADDIS_AI_API_KEY` (secret)
- `GROQ_API_KEY` (help guide + urgency, secret), `GROQ_MODEL` (optional)
- `SESSION_SECRET` (signs app session tokens, secret)
- `PUBLIC_BASE_URL` (address used in SMS links)
- `RAG_SERVICE_URL` (optional; without it Know your rights always shows the legal-aid fallback)
- `RAG_SERVICE_KEY` (shared secret sent to the RAG service as `x-rag-key`)
- `DEMO_MODE` (`true` shows the website portal's role switcher; never in production), `DASHBOARD_DEMO` (`true` runs `/dashboard` on mock data)

### `rag/.env.example`
- `DATABASE_URL` (Neon), `RAG_EMBEDDER`, `RAG_EMBED_MODEL`, `RAG_THRESHOLD`, `RAG_TOP_K`, `RAG_INCLUDE_UNAPPROVED`, `GROQ_API_KEY`, `GROQ_MODEL`, `RAG_SERVICE_KEY`

### `mobile/.env.example`
- `API_BASE_URL` (e.g. `http://10.0.2.2:3000` for Android emulator or `http://<LAN_IP>:3000` for a real phone)

---

## 8. Safety & privacy rules

1. **Never log report text, phone numbers, or sensitive survivor data.**
2. **Never store evidence in the device gallery or leave visible SOS notifications.**
3. **Never test SOS with `991` — use a teammate's test number.**
4. **Never commit `.env` files or API keys to git.**
5. **Every table uses Supabase RLS; only server-side service-role handlers write.**
6. **Providers see only consented fields for their own need; every case view is written to `access_log`.**
7. **The coordinator never sees individual cases — only aggregated numbers.**
8. **Never tell a survivor it is "too late" for care.**
