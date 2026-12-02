# Build phases

## MVP points

These are the features SafeHer's MVP must have; full details are in [SPEC.md](SPEC.md). Every track below builds part of this list.

| # | Feature | Built in |
|---|---|---|
| M0 | Safety design: Quick Exit, no traces, neutral website | A, D |
| M1 | Case from any door: self-report, AI guide, SOS, staff intake, USSD; linked to her account (email + password), case code as reference | A, C, D |
| M2 | Triage: sexual violence < 72h → health CRITICAL with countdown; never "too late" | C (logic), A + D (screens) |
| M3 | Flexible case plan: needs not order, parallel referrals, she turns needs on/off | C, A, D |
| M4 | Consent-based referral ("tell once"): fields per need, access requests she approves, forwarding, access log | C, D |
| M5 | Referral tracking and escalation: status flow, `due_at`, 30-min escalation for critical | C, D |
| M6 | Role-based provider portal: frontline, case manager, provider, org admin, coordinator, sysadmin | C (RLS), D |
| M7 | AI help guide in en/am/om/ti, feeding triage | C, A, D |
| M8 | Service directory and map: open now, 24h, last verified | C, A, D |
| M9 | Emergency SOS — unchanged: button, power ×3, voice code word, silent SMS + call, recording, tracking link | B, D |
| M10 | Coordinator statistics (anonymous) | C, D |
| M11 | Know your rights (small RAG + ask a lawyer) | E |
| M12 | USSD/SMS simulator | C, D |

**Roadmap (do not build now):** calculator disguise, iOS, IVR, accounts for under-18s.

**Tech:** React Native CLI (no Expo) + Kotlin modules · Next.js · Supabase (PostgreSQL + PostGIS, Storage, Realtime, Auth, RLS) · AfroMessage · Addis AI · MapLibre + OpenFreeMap · Python RAG on Neon pgvector.

The build has three parts: Phase 0 together, then tracks built side by side (one per person), then a final phase together. Inside each track, do the steps in order and tick them off.

| Part | Who | What it delivers | Needs first |
|---|---|---|---|
| Phase 0 | Everyone | Repo, accounts, spec, mock API contract | — |
| Track A | Person A | Survivor mobile app screens | Phase 0 (mock API until Track C is ready) |
| Track B | Person B | SOS service and voice trigger (unchanged) | Phase 0 |
| Track C | Person C | Database, RLS, triage, case plan, referrals, AI guide, USSD API | Phase 0 |
| Track D | Person D | Website — see WEBSITE_PHASES.md | Phase 0 |
| Track E | Person C, or a fifth teammate | Know your rights RAG | Phase 0 |
| Final phase | Everyone | Everything connected, tested, demo ready | All tracks |

**Rules for vibe coding:** start every prompt with "Read `docs/SPEC.md` first", ask for one feature per prompt, test on a real phone after each change, and commit to git whenever something works.

---

## Phase 0 — Everyone: setup

**Goal:** every person can run the app, the website and the database, and every AI tool reads the same spec.

**Uses:** GitHub, Node.js 20+, JDK 17, Android Studio, React Native CLI (no Expo), Next.js, Supabase, AfroMessage, Addis AI, your AI coding tool.

**Checklist:**
- [ ] Repo `safeher` with `mobile/`, `web/`, `docs/`, `rag/`; everyone added.
- [ ] React Native app in `mobile/` runs on a real Android phone.
- [ ] Next.js app in `web/` (TypeScript, App Router, Tailwind, shadcn/ui) runs.
- [ ] Supabase project created, PostGIS on, private Storage bucket `evidence`.
- [ ] Sign up for AfroMessage (request the sender name early) and Addis AI.
- [ ] `docs/SPEC.md` is the single source of truth; every AI prompt points to it.
- [ ] `web/lib/contract.ts`: request/response types for every endpoint in SPEC §6, plus mock responses, so A and D can build before the real API exists. Include the shared enums: roles, needs, priorities, referral statuses.
- [ ] `.env` files shared privately; never committed.
- [ ] Phone reaches the API: laptop Wi-Fi IP, `adb reverse`, ngrok, or Vercel. One config file in `mobile/`.
- [ ] Agree on the demo case (sexual violence "last night", Amharic) so every track tests the same story.

**Environment variables:**

| Where | Variable | Secret? |
|---|---|---|
| web | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | No |
| web | `SUPABASE_SERVICE_ROLE_KEY` | Yes, server only |
| web | `AFROMESSAGE_TOKEN`, `AFROMESSAGE_IDENTIFIER_ID`, `AFROMESSAGE_SENDER` | Yes |
| web | `ADDIS_AI_API_KEY`, `LLM_API_KEY` | Yes |
| web | `RAG_SERVICE_URL`, `DEMO_MODE` | No |
| mobile | `API_BASE_URL` | No |

**Prompt:**
```text
Read docs/SPEC.md first. In web/lib/contract.ts, write TypeScript types and mock responses for every endpoint in SPEC section 6, and export shared enums: Role, Need, Priority, ReferralStatus, AbuseType, Consent, Language. Export a mockApi object with the same function names so the mobile app and the website can use it before the real API exists.
```

**Done when:** the app opens on a real phone and calls `GET /api/health`, and both A and D can import the mock API.

---

## Track A — Survivor mobile app (person A)

**Delivers:** every screen she sees in the Android app. Works with the mock API first, then the real API from Track C.

**Uses:** React Navigation, react-native-encrypted-storage, i18next + react-i18next, react-native-permissions, axios, zustand, @maplibre/maplibre-react-native with OpenFreeMap, react-native-geolocation-service, react-native-image-picker, an audio recorder library.

### A1. Home, safety and languages
- [ ] App opens straight to Home (no PIN on opening).
- [ ] Quick Exit button on every screen that closes the app instantly.
- [ ] Four languages: `en`, `am`, `om`, `ti` (text from Track B).
- [ ] Home: big SOS button (hold 3 s), Get help (guide), Report, Services, My case, Know your rights.
- [ ] SOS setup (only if she wants SOS): phone OTP → SOS PIN → 1–3 trusted contacts. Reporting never needs this.

**Done when:** the app reopens on Home, and switching language changes every screen.

### A2. Report and triage result
- [ ] Report form: abuse type, **when it happened (required quick choices: Today / Yesterday / 2–3 days ago / Longer ago / I don't remember)**, injured?, in danger now?, under 18?, where (optional), description, photos, voice note.
- [ ] Voice note → `POST /api/stt` → fills the description for her to review.
- [ ] Consent: "Only record it" / "I want help".
- [ ] She is logged in with her Supabase account (email + password); show the case code clearly. Keep nothing sensitive on the phone.
- [ ] **Triage result screen:** if critical, show the 72h countdown, the plain-language health message and the nearest open 24h facility with Call and Directions. "In danger" → SOS and shelter first.

**Prompt:**
```text
Read docs/SPEC.md first (M1, M2). In mobile/, build a Report screen with the M1 fields, including a required "when" question with quick choices, injured / in danger / under 18 toggles, voice note to POST /api/stt, photo picker, consent choice. The user is logged in with Supabase email + password. Submit to POST /api/reports. Then show a TriageResult screen from the response: case code, priority, and if priority is critical a live countdown to health_deadline, the health message from SPEC M2 and the nearest open 24h health service with Call and Directions. Never say "too late". Cache nothing sensitive on the device.
```

**Done when:** "sexual, last night" shows a CRITICAL countdown and the nearest One-Stop Centre; "physical, longer ago" shows the normal plan.

### A3. My case (plan and consent)
- [ ] "My cases": log in with the same Supabase account → `GET /api/my/cases`.
- [ ] Shows her plan: each need with priority, status and who it's with.
- [ ] Turn each need on / later / off; choose which fields each need can see; revoke consent.
- [ ] "Who opened my case" list from the access log.

**Done when:** she turns on legal aid on the phone and the case manager sees it in the portal.

### A4. Services map and help guide
- [ ] Map with OpenFreeMap style, her location, filters by need, "open now" and "24h" badges, "last verified" date.
- [ ] Service card: Call, Directions (Google Maps link), Request help (consent).
- [ ] Help guide chat (text + mic): calls `POST /api/guide`, shows suggested services and needs as buttons, shows SOS when `showSOS` is true, and can turn the chat into a draft report.

**Done when:** the map shows real places with working buttons, and the guide answers in Amharic and creates a draft report.

---

## Track B — SOS and voice trigger in Kotlin (person B)

**Delivers:** the part that works with the phone locked in a pocket. Written in Kotlin so it keeps running when React Native's JavaScript is paused.

**Uses:** Kotlin native module in `mobile/android/`, Android foreground service (location + microphone types), SmsManager, Intent.ACTION_CALL + AudioManager, Google FusedLocationProviderClient (free, no key), AudioRecord + OkHttp, screen on/off BroadcastReceiver, sherpa-onnx (Silero VAD + speaker verification).

**Safety rule:** never test with 991. Use a teammate's number as the emergency contact.

### B1. Silent SMS and call test (do this first)
- [ ] On the real demo phone, send an SMS from the app with no sound or visible message.
- [ ] Place a call with speaker off and volume at minimum; confirm nothing is heard from the phone.
- [ ] If either fails on this phone model, switch phones or approach before building more.

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/android, create a minimal Kotlin native module SosTest with two methods callable from React Native: sendSilentSms(number, text) using SmsManager, and silentCall(number) using Intent.ACTION_CALL with speakerphone off and STREAM_VOICE_CALL set to its minimum. Add the runtime permissions and a test button in a debug screen.
```

**Done when:** a teammate gets the SMS and the call, and the demo phone makes no sound.

### B2. SOS service
- [ ] `SosService` foreground service that starts on boot and keeps running.
- [ ] Triggers: SOS button from the app, and power button pressed 3 times within 2 seconds (counted as screen on/off changes).
- [ ] 5-second silent cancel window (cancel with PIN), then put the phone in silent mode.
- [ ] SMS from the phone to all contacts: map link + "You will receive a silent call. Stay quiet and listen. Do not call back."
- [ ] Call `POST /api/alerts` (server sends the AfroMessage SMS with the tracking link).
- [ ] Silent call to contact 1; if no answer, contacts 2 and 3.
- [ ] Record audio in 15-second chunks and upload; send location every 30 seconds; use last known location if GPS is off.
- [ ] "I'm safe" with PIN stops everything and calls `POST /api/alerts/:id/safe`.
- [ ] Bridge to React Native: `SOS.start()`, `SOS.setContacts()`, `SOS.trigger()`, `SOS.cancel(pin)`, events back to JavaScript.

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/android, write a Kotlin React Native native module SosModule and a foreground service SosService (location + microphone types, starts on boot). Triggers: a JS call, and 3 SCREEN_ON/SCREEN_OFF broadcasts within 2 seconds. On trigger: wait 5 s (cancellable with PIN), set ringer to silent, send SMS with SmsManager to saved contacts including a Google Maps link from FusedLocationProviderClient, POST to /api/alerts, call contact 1 silently and move to contacts 2 and 3 if unanswered, record with AudioRecord in 15 s chunks and upload to /api/alerts/:id/audio, and send location to /api/alerts/:id/location every 30 s. Add permissions to AndroidManifest and a TypeScript wrapper SOS.
```

**Done when:** with the phone locked in a pocket, pressing power 3 times sends the SMS, the teammate's phone rings and hears the room, the dashboard shows the alert, and the phone stays silent.

### B3. Voice trigger (additional feature)
- [ ] Install the sherpa-onnx speaker identification demo APK and check how well it recognizes your voices.
- [ ] Add the sherpa-onnx Android library and the models `silero_vad.onnx` and a small speaker-embedding model.
- [ ] Enrollment: she says her code word 5 times; save the word templates and her voiceprint, encrypted, on the phone.
- [ ] Listening in `SosService`: speech detected → code word matches (MFCC + DTW) → voice matches (speaker verification) → same trigger as the power button.
- [ ] Tune thresholds so her voice passes and teammates fail; test in street noise, in a taxi, and with music.
- [ ] On/off switch in settings.

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/android, integrate the sherpa-onnx Android library. Add a VoiceTrigger class used by SosService: read the mic at 16 kHz with AudioRecord, run Silero VAD, and on each speech segment (1) compare MFCC features with 5 enrolled templates using DTW, (2) compute a speaker embedding with SpeakerEmbeddingExtractor and verify it with SpeakerEmbeddingManager. If both pass, call SosService.trigger("voice"). Expose an enrollment flow to React Native that records 5 samples and saves templates encrypted. Follow the sherpa-onnx speaker-identification Android example for the API.
```

**Done when:** her code word triggers SOS from a locked phone at least 8 times out of 10, and teammates saying the word do not. If it is not reliable, show it as beta; the main triggers still work.

---

## Track C — Backend, database and AI (person C)

**Delivers:** the database with role-based RLS, the triage and case-plan logic, every API endpoint in `web/app/api/`, SMS, speech-to-text, the AI guide and the USSD endpoint.

**Uses:** Supabase (PostgreSQL + PostGIS, Storage, Auth, Realtime), Supabase CLI migrations, @supabase/supabase-js (server), Next.js route handlers, Zod, bcrypt, AfroMessage, Addis AI.

### C1. Database and roles
- [ ] Migrations in `supabase/migrations` for every table in SPEC §5, including `organizations`, `staff` (role, org_id, service_type), `referrals` (need, priority, due_at, escalated, added_by, forwarded_from), `consents`, `case_notes`, `case_events`, `access_log`.
- [ ] RLS on every table, with no public access. Policies:
  - `provider`: referrals for own org only; report fields only where a consent exists for that need.
  - `case_manager`: cases assigned to them.
  - `org_admin`: own org's staff and services.
  - `coordinator`: no case rows, only stats views.
  - `case_notes`: own org only.
- [ ] Views for stats (aggregated; hide groups smaller than 5).
- [ ] `nearby_services(lat, lng, service_type, open_now)` ordered by distance.
- [ ] Seed: `docs/services.json`, organisations, and one test login per role (credentials in a seed file, not in chat).

**Prompt:**
```text
Read docs/SPEC.md first (sections 1, 3 M6, 5, 8). In web/, write Supabase SQL migrations for every table in SPEC section 5 with RLS enabled and no public policies. Add policies per role as described in SPEC M6, using a helper function current_staff() that reads staff by auth.uid(). Providers may read only consented fields: expose a security-definer function get_case_for_staff(report_id) that returns only fields in consents for the provider's need and inserts a row into access_log. Add aggregated stats views that suppress counts under 5. Add nearby_services(lat, lng, service_type, open_now). Seed services, organisations and one test staff account per role.
```

**Done when:** logged in as the health provider you see only health-consented fields; as the coordinator you see no case at all.

### C2. Cases, triage and case plan
- [ ] `POST /api/reports`: save the case, link it to the logged-in survivor, generate a code (`SS-4821-KQ`), run triage, create needs and referrals, and write `case_events`.
- [ ] Triage function (pure, unit-tested) with the rules in SPEC M2: sexual < 72h or unknown → health critical + `health_deadline`; injured → health high; in danger → protection/shelter first; minor flag.
- [ ] `GET /api/my/cases`, `POST /api/my/cases/link` (walk-in link code, rate-limited), access requests, `GET /api/case/plan`, `PATCH /api/case/needs/:need`, consent create/revoke.
- [ ] `POST /api/portal/cases` for staff intake (same triage).

**Prompt:**
```text
Read docs/SPEC.md first (M1–M4). In web/lib/triage.ts, write a pure function triage(report) that returns priority, health_deadline and the list of needs with priority, following SPEC M2 exactly. Add unit tests for: sexual last night, sexual 5 days ago, sexual unknown time, physical injured, in danger, minor. Then build POST /api/reports, GET /api/my/cases, POST /api/my/cases/link (rate-limited), GET /api/case/plan, PATCH /api/case/needs/:need and the consent endpoints. Write a case_events row for every change; never put story text in events or logs.
```

**Done when:** the unit tests pass, and the demo case comes back CRITICAL with a 72h deadline and a health referral to the nearest open 24h facility.

### C3. Referrals, forwarding and escalation
- [ ] `POST /api/referrals`, `PATCH /api/referrals/:id` (status flow from SPEC M5), `POST /api/referrals/:id/forward` (consented packet travels).
- [ ] Providers can suggest a need (`suggested`); it becomes active when she or the case manager confirms.
- [ ] Escalation job (Supabase cron or Vercel cron): critical referral not accepted within 30 min → next nearest open facility, `escalated = true`, event logged.
- [ ] Overdue flag when `due_at` has passed.
- [ ] Evidence uploads go to the private `evidence` bucket; staff get short-lived signed links only for consented evidence.

**Done when:** an unaccepted critical referral escalates by itself, and a forwarded referral shows up at legal aid with only the timeline fields.

### C4. Alerts, guide, speech-to-text and USSD
- [ ] `POST /api/auth/otp`, `POST /api/auth/verify`, `POST /api/contacts` (AfroMessage).
- [ ] `POST /api/alerts`, `/location`, `/safe`; AfroMessage SMS with `/t/[token]`.
- [ ] `POST /api/stt` (Addis AI).
- [ ] `POST /api/guide`: safety system prompt, asks "safe now / hurt / when / what help"; returns `{reply, needs[], suggestedServiceIds[], showSOS, draftReport?}`.
- [ ] `POST /api/ussd`: menu *1 Get help · 2 Check my case · 3 Nearest service · 4 Health within 72h info*; "Get help" creates a minimal case and runs triage.
- [ ] `GET /api/stats` for the coordinator (from the views).
- [ ] Rate-limit OTP, case-open, alerts and USSD; never log report text or phone numbers.

**Done when:** “ባለቤቴ ይደበድበኛል” gets a calm Amharic reply with needs and services, and the USSD flow creates a case with a code.

---

## Track D — Website (person D)

The website is planned on its own in [WEBSITE_PHASES.md](WEBSITE_PHASES.md): public pages, survivor accounts (email + password), Create referral, My cases, Assist bot, role-based portal, services data and translations. The website does not use AfroMessage.

---

## Track E — Know your rights RAG in Python (person C, or a fifth teammate)

**Delivers:** a small legal assistant: about 30 key articles in Neon, a Python service that answers from them, and "Ask a lawyer anonymously".

**Uses:** Python, FastAPI + Uvicorn, Neon PostgreSQL + pgvector, sentence-transformers BGE-M3, groq SDK, pydantic, Addis AI translate.

### E1. Law knowledge
- [ ] Pick ~30 key articles from the Criminal Code 414/2004 and Revised Family Code 213/2000 (English and Amharic) and clean them by hand.
- [ ] Neon table `law_chunks` with HNSW and text indexes; ingestion script; lawyer notes with `source = lawyer_note`.

**Done when:** "my husband beats me" returns the right Criminal Code article near the top.

### E2. Ask endpoint
- [ ] `POST /ask`: danger check → embed → top 5 approved chunks (lawyer notes first) → threshold.
- [ ] Good match: Groq answers only from these articles, in her language, with citations and "General information, not legal advice."
- [ ] No match: fallback to nearby free legal aid and "Ask a lawyer".
- [ ] Next.js `POST /api/rights/ask` proxies it; the app and website never call it directly.

**Prompt:**
```text
Read docs/SPEC.md first (M11). In rag/, add FastAPI POST /ask {text, lang}: if the text signals immediate danger return {type: "sos"}; embed with bge-m3; query approved law_chunks with lawyer notes first then cosine distance, limit 5; drop rows below THRESHOLD; if none return {type: "fallback"}; else call Groq with a prompt that allows only the given articles, answers in lang, cites law and article, never predicts outcomes, and ends with "General information, not legal advice." Return {type: "answer", text, citations}.
```

**Done when:** an Amharic question gets an Amharic answer citing the right article, and an unrelated one returns the fallback.

### E3. Ask a lawyer
- [ ] `legal_questions` endpoints (Q-code, check by code, lawyer answers); phone numbers stripped from the text.
- [ ] Legal questions inbox in the portal for `provider` with `service_type = legal`.
- [ ] 20 test questions with lawyer-approved answers; rerun after every change.

**Done when:** an unmatched question reaches the portal, the lawyer answers, and the answer shows by code.

---

## Final phase — Everyone: connect, test and demo

**Goal:** the full demo works every time, on a weak network, with real phones.

**Uses:** 2 real Android phones with SIM and airtime, a laptop with the portal, a mobile hotspot, a screen recorder, your pitch slides.

**Checklist:**
- [ ] Switch the app and website from mock data to the real API everywhere.
- [ ] Seed demo data: 20–30 services, one test login per role, a few cases in different states (one critical, one escalated, one completed).
- [ ] Role check: log in as each role and confirm it sees only what SPEC M6 allows. The coordinator sees no case.
- [ ] Consent check: the health provider never sees legal-only fields; revoking consent hides them immediately.
- [ ] Triage check: run the C2 unit tests and the demo case on app, website and USSD.
- [ ] Escalation check: leave a critical referral unaccepted and confirm it escalates.
- [ ] SOS: emergency contact = a teammate's phone, never 991. Battery optimization off. Test every trigger 10 times (SOS button, power button, voice) after a long lock.
- [ ] Privacy check: no SMS, reports, history or notifications left on the phone or in the browser.
- [ ] Wake the Supabase project before the demo.
- [ ] Record a backup video of the full demo.
- [ ] Pitch slides: problem (UN Women challenges), solution, live demo, Track 1 coverage, roles and consent, architecture, safety and privacy, roadmap, team.
- [ ] Rehearse the demo flow in SPEC §3 until it runs without a mistake.

**Prompt:**
```text
Read docs/SPEC.md first. Review the whole safeher repo for: secrets committed to git, RLS policies that let a role see more than SPEC M6 allows, endpoints that return non-consented fields, report text or phone numbers in logs, sensitive data stored unencrypted on the phone, crashes when location or internet is off, and any path where SOS could make a sound or show a notification. List each problem with file and line, then fix them one by one.
```

**Done when:** the team runs the full demo 5 times in a row without a failure, and the backup video is saved.
