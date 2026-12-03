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
- [x] Create the GitHub repo `safeher` with folders `mobile/`, `web/`, `docs/` and add everyone.
- [ ] Create the React Native app in `mobile/` and run it on a real Android phone.
- [x] Create the Next.js app in `web/` (TypeScript, App Router, Tailwind) and run it.
- [ ] Create the Supabase project, turn on PostGIS, create a private Storage bucket `evidence`.
- [ ] Sign up for AfroMessage (request the sender name early) and Addis AI.
- [x] Write `docs/SPEC.md`: copy in the MVP spec tab (features, data model, endpoints, safety rules). Every AI prompt points to this file.
- [x] Write `web/lib/contract.ts`: request and response types for every endpoint, plus mock responses, so A and D can build before the real API exists.
- [x] Create `.env` files and share the keys privately; never commit them.
- [x] Connect the phone to the API: the phone cannot reach localhost. Use the laptop's Wi-Fi IP (same network), an ngrok tunnel, or deploy `web/` to Vercel. Put the API address in one config file in `mobile/`.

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

### A1. Signup and home
- [x] After signup, the app opens straight to Home (no PIN on opening).
- [x] Quick-exit button on every screen that closes the app instantly.
- [x] Signup: language → phone → OTP → set SOS cancel PIN → add 1–3 trusted contacts.
- [x] Four languages: `en.json`, `am.json`, `om.json`, `ti.json` (text from Track D). *(Drafts in `mobile/src/i18n/locales/`; am/om/ti still need native-speaker review.)*
- [x] Permission screen explaining location ("Allow all the time"), microphone, SMS and phone.
- [x] Home screen: big SOS button (hold 3 seconds), Report, Help guide, Map, Check my case.
- [x] App name and icon: SafeHer.

**Prompt:**
```text
Read docs/SPEC.md first (M1, M2). In mobile/, build a Report screen with the M1 fields, including a required "when" question with quick choices, injured / in danger / under 18 toggles, voice note to POST /api/stt, photo picker, consent choice. The user is logged in with Supabase email + password. Submit to POST /api/reports. Then show a TriageResult screen from the response: case code, priority, and if priority is critical a live countdown to health_deadline, the health message from SPEC M2 and the nearest open 24h health service with Call and Directions. Never say "too late". Cache nothing sensitive on the device.
```

**Done when:** "sexual, last night" shows a CRITICAL countdown and the nearest One-Stop Centre; "physical, longer ago" shows the normal plan.

### A2. Report and case check
- [x] Report form: abuse type, when, where (optional), description, photos, voice note, consent ("Only record it" / "I want help").
- [x] Voice note uploads to the speech-to-text endpoint and fills the description for her to review.
- [x] Submit, then show the case code clearly; keep nothing sensitive on the phone.
- [x] "Check my case" screen: enter case code, see status.

**Done when:** she turns on legal aid on the phone and the case manager sees it in the portal.

### A4. Services map and help guide
- [ ] Map with OpenFreeMap style, her location, filters by need, "open now" and "24h" badges, "last verified" date.
- [ ] Service card: Call, Directions (Google Maps link), Request help (consent).
- [ ] Help guide chat (text + mic): calls `POST /api/guide`, shows suggested services and needs as buttons, shows SOS when `showSOS` is true, and can turn the chat into a draft report.

### A3. Services map and help guide
- [x] Map with OpenFreeMap style, her location dot, and category filters (health, legal, psychosocial, protection).
- [x] Service card: address, phone, hours, Call, Directions (opens Google Maps app by link), Request help.
- [x] Help guide chat screen with text and microphone; suggested services show as buttons; "show SOS" answers bring up the SOS button.
- [x] SOS settings screen: contacts, test mode contact, voice trigger on/off, enroll code word (uses Track B).

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/, build a Services map using @maplibre/maplibre-react-native with style https://tiles.openfreemap.org/styles/liberty, the user's location from react-native-geolocation-service, category filter chips, markers from GET /api/services/nearby, and a bottom card with Call, Directions (Linking to https://www.google.com/maps/dir/?api=1&destination=lat,lng) and Request help (POST /api/referrals). Build a HelpGuide chat screen that calls POST /api/guide and shows suggestedServiceIds as buttons and the SOS button when showSOS is true.
```

**Done when:** the map shows real places near you with working buttons, and the help guide answers in Amharic.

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
- [x] `SosService` foreground service that starts on boot and keeps running. *(code done, not yet tested on a phone)*
- [x] Triggers: SOS button from the app, and power button pressed 3 times within 2 seconds (counted as screen on/off changes). *(code done, not yet tested on a phone)*
- [x] 5-second silent cancel window (cancel with PIN), then put the phone in silent mode. *(code done, not yet tested on a phone)*
- [x] SMS from the phone to all contacts: map link + "You will receive a silent call. Stay quiet and listen. Do not call back." *(code done, not yet tested on a phone)*
- [x] Call `POST /api/alerts` (server sends the AfroMessage SMS with the tracking link). *(code done, not yet tested on a phone)*
- [x] Silent call to contact 1; if no answer, contacts 2 and 3. *(code done, not yet tested on a phone)*
- [x] Record audio in 15-second chunks and upload; send location every 30 seconds; use last known location if GPS is off. *(code done, not yet tested on a phone)*
- [x] "I'm safe" with PIN stops everything and calls `POST /api/alerts/:id/safe`. *(code done, not yet tested on a phone)*
- [x] Bridge to React Native: `SOS.start()`, `SOS.setContacts()`, `SOS.trigger()`, `SOS.cancel(pin)`, events back to JavaScript. *(code done, not yet tested on a phone)*

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/android, write a Kotlin React Native native module SosModule and a foreground service SosService (location + microphone types, starts on boot). Triggers: a JS call, and 3 SCREEN_ON/SCREEN_OFF broadcasts within 2 seconds. On trigger: wait 5 s (cancellable with PIN), set ringer to silent, send SMS with SmsManager to saved contacts including a Google Maps link from FusedLocationProviderClient, POST to /api/alerts, call contact 1 silently and move to contacts 2 and 3 if unanswered, record with AudioRecord in 15 s chunks and upload to /api/alerts/:id/audio, and send location to /api/alerts/:id/location every 30 s. Add permissions to AndroidManifest and a TypeScript wrapper SOS.
```

**Done when:** with the phone locked in a pocket, pressing power 3 times sends the SMS, the teammate's phone rings and hears the room, the dashboard shows the alert, and the phone stays silent.

### B3. Voice trigger (additional feature)
- [ ] Install the sherpa-onnx speaker identification demo APK and check how well it recognizes your voices.
- [x] Add the sherpa-onnx Android library and the models `silero_vad.onnx` and a small speaker-embedding model. *(code done, not yet tested on a phone)*
- [x] Enrollment: she says her code word 5 times; save the word templates and her voiceprint, encrypted, on the phone. *(code done, not yet tested on a phone)*
- [x] Listening in `SosService`: speech detected → code word matches (MFCC + DTW) → voice matches (speaker verification) → same trigger as the power button. *(code done, not yet tested on a phone)*
- [ ] Tune thresholds so her voice passes and teammates fail; test in street noise, in a taxi, and with music.
- [x] On/off switch in settings.

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/android, integrate the sherpa-onnx Android library. Add a VoiceTrigger class used by SosService: read the mic at 16 kHz with AudioRecord, run Silero VAD, and on each speech segment (1) compare MFCC features with 5 enrolled templates using DTW, (2) compute a speaker embedding with SpeakerEmbeddingExtractor and verify it with SpeakerEmbeddingManager. If both pass, call SosService.trigger("voice"). Expose an enrollment flow to React Native that records 5 samples and saves templates encrypted. Follow the sherpa-onnx speaker-identification Android example for the API.
```

**Done when:** her code word triggers SOS from a locked phone at least 8 times out of 10, and teammates saying the word do not. If it is not reliable, show it as beta; the main triggers still work.

---

## Track C — Backend, database and AI (person C)

**Delivers:** the database with role-based RLS, the triage and case-plan logic, every API endpoint in `web/app/api/`, SMS, speech-to-text, the AI guide and the USSD endpoint.

**Uses:** Supabase (PostgreSQL + PostGIS, Storage, Auth, Realtime), Supabase CLI migrations, @supabase/supabase-js (server), Next.js route handlers, Zod, bcrypt, AfroMessage, Addis AI.

### C1. Database
- [x] SQL migrations in `supabase/migrations` for: users, trusted_contacts, alerts, alert_locations, recordings, reports, services, referrals, staff. Location columns are `geography(Point, 4326)`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Row Level Security on for every table with no public access; only the server reads and writes. Staff can read only their own service's cases. *(code done, not yet run against Supabase/AfroMessage)*
- [x] SQL function `nearby_services(lat, lng, category)` sorted by distance. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Seed script that loads `docs/services.json` (from Track D). *(code done, not yet run against Supabase/AfroMessage)*

**Prompt:**
```text
Read docs/SPEC.md first (sections 1, 3 M6, 5, 8). In web/, write Supabase SQL migrations for every table in SPEC section 5 with RLS enabled and no public policies. Add policies per role as described in SPEC M6, using a helper function current_staff() that reads staff by auth.uid(). Providers may read only consented fields: expose a security-definer function get_case_for_staff(report_id) that returns only fields in consents for the provider's need and inserts a row into access_log. Add aggregated stats views that suppress counts under 5. Add nearby_services(lat, lng, service_type, open_now). Seed services, organisations and one test staff account per role.
```

**Done when:** logged in as the health provider you see only health-consented fields; as the coordinator you see no case at all.

### C2. API endpoints and SMS
- [x] `POST /api/auth/otp`, `POST /api/auth/verify` (AfroMessage OTP). *(code done, not yet run against Supabase/AfroMessage)*
- [x] `POST /api/contacts` (sends the "you were added as an emergency contact" SMS). *(code done, not yet run against Supabase/AfroMessage)*
- [x] `POST /api/alerts`, `POST /api/alerts/:id/location`, `POST /api/alerts/:id/audio`, `POST /api/alerts/:id/safe`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] `POST /api/reports` (generates a unique case code like `SS-4821`), `GET /api/reports/:caseCode`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] `GET /api/services/nearby`, `POST /api/referrals`, `PATCH /api/referrals/:id`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Evidence uploads go into the private `evidence` bucket; only the file path is saved; the dashboard gets short-lived signed links. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Limit how often OTP and alert endpoints can be called; never write report text into logs. *(code done, not yet run against Supabase/AfroMessage)*

**Prompt:**
```text
Read docs/SPEC.md first (M1–M4). In web/lib/triage.ts, write a pure function triage(report) that returns priority, health_deadline and the list of needs with priority, following SPEC M2 exactly. Add unit tests for: sexual last night, sexual 5 days ago, sexual unknown time, physical injured, in danger, minor. Then build POST /api/reports, GET /api/my/cases, POST /api/my/cases/link (rate-limited), GET /api/case/plan, PATCH /api/case/needs/:need and the consent endpoints. Write a case_events row for every change; never put story text in events or logs.
```

**Done when:** the unit tests pass, and the demo case comes back CRITICAL with a 72h deadline and a health referral to the nearest open 24h facility.

### C3. Speech-to-text and AI help guide
- [x] `POST /api/stt`: audio in, text out, through Addis AI (Amharic, Afaan Oromo). *(code done, not yet run against Supabase/AfroMessage)*
- [x] `POST /api/guide`: chat with a fixed safety system prompt and the services list as context; replies in her language; returns `{reply, suggestedServiceIds, showSOS}`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Guide rules: ask if she is safe; danger → showSOS; injury or sexual assault → health or one-stop center; justice → legal aid; talk → counseling; leave home → shelter; never blame; always offer a human service. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Urgency label (high, medium, low) added to each new report for the dashboard. *(code done, not yet run against Supabase/AfroMessage)*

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

Built on the mobile track: the caseworker dashboard (`/dashboard`) and the live tracking page (`/t/[token]`) below. The website's own staff portal is `/portal` (WEBSITE_PHASES W7).

**Delivers:** the caseworker website, the live tracking page for trusted contacts, the services list and the translations.

**Uses:** Next.js pages in `web/`, Tailwind + shadcn/ui, Supabase Auth (staff login), Supabase Realtime (live updates), maplibre-gl with OpenFreeMap, Overpass Turbo (overpass-turbo.eu) for OpenStreetMap data.

### D1. Services data and translations
- [x] Export police stations, hospitals and clinics in Addis Ababa from Overpass Turbo. *(`npm run export:osm` → `docs/services.candidates.json`, 262 unchecked places)*
- [x] Add by hand: one-stop centers, legal aid offices, counseling centers, shelters, women's associations. *(26 places in `docs/services.json`: the 5 Addis one-stop centres, 5 hospitals, 3 legal, 8 police, 2 shelters, 1 counselling, 1 association; each with its public source.)*
- [ ] Check each place: name, category, address, phone, opening hours, GPS point; keep 20–30 good ones in `docs/services.json`. *(Researched, not yet phoned: work through each entry's `needsCheck`, then set `verified: true`. 10 have no phone yet; 7 have landmark GPS.)*
- [ ] Write all app text in English, then get Amharic, Afaan Oromo and Tigrinya versions checked by native speakers (`en.json`, `am.json`, `om.json`, `ti.json`).

**Done when:** `docs/services.json` and the four language files are in the repo.

### D2. Caseworker dashboard
- [x] Staff login with Supabase Auth; each staff account belongs to one service. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*
- [x] Reports inbox: urgency, type, date, status; filter by status. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*
- [x] Case page: report text, evidence, audio player, status (Received → Contacted → Supported → Closed), notes. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*
- [x] Live alerts page: map with active alerts, location trail, audio as it arrives, "I'm safe" status, updated live with Supabase Realtime. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*

**Prompt:**
```text
Read docs/SPEC.md first. In web/ (Next.js App Router, Tailwind, shadcn/ui), add Supabase Auth email login linked to the staff table. Build /dashboard/reports (table with urgency, type, date, status, filters), /dashboard/reports/[id] (details, evidence, audio player using signed URLs, status select that calls PATCH /api/referrals/:id), and /dashboard/alerts (maplibre-gl map with style https://tiles.openfreemap.org/styles/liberty showing active alerts and their location trails, updated live with Supabase Realtime on the alerts and alert_locations tables). Use mock data from web/lib/contract.ts until the API is ready.
```

**Done when:** a report sent from the phone appears in the inbox, and changing its status shows on the phone's case check.

### D3. Live tracking page
- [x] Public page `/t/[token]` that shows one alert's live location on a map for trusted contacts. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*
- [x] Shows "She is safe" when the alert ends, and the link stops working after that. *(built; try it with DASHBOARD_DEMO=true; not yet run against Supabase)*
- [x] No other data about her on the page.

**Prompt:**
```text
Read docs/SPEC.md first. In web/, add a public page /t/[token] that loads one active alert by token, shows its latest location and trail on a maplibre-gl map with OpenFreeMap, updates live with Supabase Realtime, shows "She is safe" when the alert is closed, and returns not found for unknown or expired tokens. Show no name, phone or report data.
```

**Done when:** the tracking link from the SMS opens on a teammate's phone and moves as the demo phone moves.

---

## Track E — Know your rights RAG in Python (person C, or a fifth teammate)

**Delivers:** a small legal assistant: about 30 key articles in Neon, a Python service that answers from them, and "Ask a lawyer anonymously".

**Uses:** Python, FastAPI + Uvicorn, Neon PostgreSQL + pgvector, sentence-transformers BGE-M3, groq SDK, pydantic, Addis AI translate.

### E1. Law knowledge
- [ ] Get the official texts: Criminal Code 414/2004, Revised Family Code 213/2000, Constitution Art. 35 (English and Amharic). *(Not done: put the PDFs in `rag/laws/`. Until then `rag/data/seed_articles.json` has 15 short starter summaries, not lawyer-approved.)*
- [x] Turn PDFs into clean text (OCR for scanned Amharic) and split by article. *(`rag/ingest.py` + `safeher_rag/articles.py`; English, Amharic and Ethiopic numerals tested; not yet run on the real PDFs.)*
- [x] Neon table `law_chunks` (source, law_name, article, title, language, content, version, approved, embedding vector(1024), search text) with HNSW and text indexes. *(`rag/schema.sql`; optional now. For the demo the law runs from local files: `ingest.py --pdf` writes `rag/data/laws/*.json`, searched in memory with saved embeddings, no Neon.)*
- [x] Ingestion script: embed every article and load it; lawyer notes go in the same table with `source = lawyer_note`.

**Done when:** "my husband beats me" returns the right Criminal Code article near the top.

### E2. Ask endpoint
- [x] `POST /ask`: danger check → embed question → top 5 approved chunks (lawyer notes first) → score threshold.
- [x] Good match: Groq answers with a strict prompt (only these articles, her language, simple words, cite articles, disclaimer).
- [x] No good match: return fallback so the app shows nearby legal aid and "Ask a lawyer".
- [x] If Groq's Amharic or Oromo is weak: answer in English, translate with Addis AI. *(In the Next.js route; checked live in Amharic.)*
- [x] Next.js `POST /api/rights/ask` calls the Python service; the app never calls it directly.

**Prompt:**
```text
Read docs/SPEC.md first (M11). In rag/, add FastAPI POST /ask {text, lang}: if the text signals immediate danger return {type: "sos"}; embed with bge-m3; query approved law_chunks with lawyer notes first then cosine distance, limit 5; drop rows below THRESHOLD; if none return {type: "fallback"}; else call Groq with a prompt that allows only the given articles, answers in lang, cites law and article, never predicts outcomes, and ends with "General information, not legal advice." Return {type: "answer", text, citations}.
```

**Done when:** an Amharic question gets an Amharic answer citing the right article, and an unrelated one returns the fallback.

### E3. Ask a lawyer and quality
- [x] Supabase table `legal_questions` (code, language, question, AI answer, status, lawyer answer, answered_by); no user ID; lawyer role only.
- [x] Endpoints: send question (returns Q-code), check by code, lawyer answers; phone numbers stripped from the text.
- [x] App: rights chat screen, "Ask a lawyer", "Check my question"; dashboard: legal questions inbox. *(Not yet tested on a phone.)*
- [ ] 50 test questions with lawyer-approved answers; run them after every change and tune the threshold. *(Started: 24 questions in `rag/data/test_questions.json` and `rag/eval.py` with a threshold sweep. Needs a lawyer and a run with BGE-M3.)*
- [x] Website: Ask a lawyer for logged-in survivors (answer on `/rights/questions/[code]` and in My cases) and the lawyer inbox `/portal/questions` (WEBSITE_PHASES W6.5).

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
