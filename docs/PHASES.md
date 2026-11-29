# Build phases

## MVP points

These are all the features SafeHer's MVP must have; every track below builds part of this list.

### 1. Safety design
- App opens straight to the home screen, no PIN (calculator disguise and PIN lock can be added later).
- Quick-exit button on every screen that closes the app instantly.
- No traces on the phone: no history, gallery files or notifications; data encrypted; she can delete everything.

### 2. Signup and languages
- Phone number verified with an AfroMessage OTP; a short PIN used only to cancel an SOS or say "I'm safe".
- 1–3 trusted contacts, each confirmed by SMS.
- English, Amharic, Afaan Oromo and Tigrinya.

### 3. Confidential reporting
- Anonymous report: abuse type, when, where (optional), description, photos.
- Voice report in Amharic or Afaan Oromo, turned into text by Addis AI.
- Consent choice: "Only record it" or "I want help".
- Case code (like `SS-4821`) to check status later.

### 4. AI help guide
- Chat or voice in her language.
- Asks if she is safe, then guides her to health, legal, counseling, shelter or SOS.
- Never blames, never acts as a counselor, always offers a human service.

### 5. Services map and referral
- Map (MapLibre + OpenFreeMap) of 20–30 checked places in Addis Ababa: health, legal, psychosocial, protection.
- Call, Directions (Google Maps app link) and Request help buttons.

### 6. Emergency SOS
- Main triggers: SOS button (hold 3 seconds) and power button pressed 3 times.
- Additional trigger: secret code word in her voice (sherpa-onnx, on the phone).
- 5-second silent cancel with PIN; phone stays completely silent.
- SMS from her phone with location, plus AfroMessage SMS with a live-tracking link.
- Silent open-line call to contact 1, then 2 and 3.
- Hidden audio recording and location every 30 seconds, uploaded to Supabase.
- "I'm safe" with PIN ends the alert and tells contacts.

### 7. Caseworker dashboard and tracking page
- Staff login; each service sees only its own cases.
- Reports inbox with AI urgency label; case status Received → Contacted → Supported → Closed.
- Live alerts map with location trail and audio (Supabase Realtime).
- Public tracking page for trusted contacts that stops when she is safe.

### 8. Know your rights (AI legal assistant)
- She asks a legal question; the answer comes from Ethiopian law (RAG) with the article cited.
- No good match → nearby free legal aid, or ask a lawyer anonymously (question code; answered in the dashboard).
- Python + Neon pgvector + BGE-M3 embeddings + Groq; lawyer-approved notes and a test set.

**Tech:** React Native CLI (no Expo) + Kotlin modules · Next.js · Supabase (PostgreSQL + PostGIS, Storage, Realtime, Auth) · AfroMessage · Addis AI · sherpa-onnx · MapLibre + OpenFreeMap.

The build has three parts: Phase 0 together, then four tracks built side by side (one per person), then a final phase together. Inside each track, do the steps in order and tick them off.

| Part | Who | What it delivers | Needs first |
|---|---|---|---|
| Phase 0 | Everyone | Repo, accounts, spec file, mock API | — |
| Track A | Person A | All app screens | Phase 0 (uses mock API until Track C is ready) |
| Track B | Person B | SOS service and voice trigger | Phase 0 |
| Track C | Person C | Database, API, AI guide, speech-to-text | Phase 0 |
| Track D | Person D | Dashboard, tracking page, services data, translations | Phase 0 (uses mock API until Track C is ready) |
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
| web | `ADDIS_AI_API_KEY` | Yes |
| mobile | `API_BASE_URL` | No |

**Prompt:**
```text
Set up a repo called safeher with mobile/ (React Native CLI, TypeScript, Android only, no Expo) and web/ (Next.js App Router, TypeScript, Tailwind, shadcn/ui). Add ESLint, Prettier, a root README with run commands, .env.example files with the variables in docs/SPEC.md, and a .gitignore that excludes env files and Android build output. In mobile/, add src/config.ts that reads API_BASE_URL.
```

**Done when:** the app opens on a real phone and successfully calls a test endpoint on the website.

---

## Track A — Mobile app screens (person A)

**Delivers:** every screen she sees. Works with the mock API first, then the real API from Track C.

**Uses:** React Navigation, react-native-encrypted-storage, i18next + react-i18next, react-native-permissions, axios, zustand, @maplibre/maplibre-react-native with OpenFreeMap, react-native-geolocation-service, react-native-image-picker, react-native-audio-recorder-player.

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
Read docs/SPEC.md first. In mobile/, make Home the first screen after signup (no PIN on opening). Add a QuickExit button component that closes the app. Build signup (language, phone, OTP, SOS cancel PIN, 1–3 contacts) using the endpoints in web/lib/contract.ts, storing secrets in react-native-encrypted-storage. Set up i18next with en, am, om, ti. Build Home with a hold-to-activate SOS button that calls SOS.trigger() (a stub until Track B delivers it).
```

**Done when:** a new user signs up, the app reopens on Home, and switching language changes every screen.

### A2. Report and case check
- [x] Report form: abuse type, when, where (optional), description, photos, voice note, consent ("Only record it" / "I want help").
- [x] Voice note uploads to the speech-to-text endpoint and fills the description for her to review.
- [x] Submit, then show the case code clearly; keep nothing sensitive on the phone.
- [x] "Check my case" screen: enter case code, see status.

**Prompt:**
```text
Read docs/SPEC.md first. In mobile/, build a Report screen with the M1 fields, a voice-note button that records and calls POST /api/stt to fill the description, photo picker, and consent choice. Submit to POST /api/reports and show the returned case code; cache nothing on the device. Build a CheckCase screen that calls GET /api/reports/:caseCode.
```

**Done when:** a report sent from the phone appears in the database with a case code, and the case status shows on the phone.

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

**Delivers:** the database, every API endpoint in `web/app/api/`, SMS sending, speech-to-text and the AI help guide.

**Uses:** Supabase (PostgreSQL + PostGIS, Storage), Supabase CLI for SQL migrations, @supabase/supabase-js on the server only, Next.js route handlers, Zod, bcrypt, AfroMessage SMS API, Addis AI speech-to-text, Addis AI chat or another LLM API for the guide.

### C1. Database
- [x] SQL migrations in `supabase/migrations` for: users, trusted_contacts, alerts, alert_locations, recordings, reports, services, referrals, staff. Location columns are `geography(Point, 4326)`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Row Level Security on for every table with no public access; only the server reads and writes. Staff can read only their own service's cases. *(code done, not yet run against Supabase/AfroMessage)*
- [x] SQL function `nearby_services(lat, lng, category)` sorted by distance. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Seed script that loads `docs/services.json` (from Track D). *(code done, not yet run against Supabase/AfroMessage)*

**Prompt:**
```text
Read docs/SPEC.md first. In web/, use Supabase (no Prisma). Write SQL migrations in supabase/migrations for the tables in the data model, with location columns as geography(Point,4326), Row Level Security on for every table and no public policies. Add a policy so a logged-in staff user can read reports and referrals for their own service only. Add a PostGIS function nearby_services(lat, lng, category) ordered by distance. Write a seed script that loads docs/services.json.
```

**Done when:** `nearby_services` returns the closest police stations to a test point in Addis Ababa.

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
Read docs/SPEC.md first. In web/, build these Next.js route handlers using the types in web/lib/contract.ts and a server-only Supabase client with the service-role key: [the endpoint list in docs/SPEC.md]. Send SMS through the AfroMessage API (token, identifier id and sender from env). On POST /api/alerts, SMS all contacts a tracking link to /t/[token]. Generate unique case codes like SS-4821. Upload evidence to the private evidence bucket and return signed URLs. Validate all input with Zod and rate-limit OTP and alert routes.
```

**Done when:** creating an alert from Postman sends a real SMS to a teammate, and a report gets a case code that can be looked up.

### C3. Speech-to-text and AI help guide
- [x] `POST /api/stt`: audio in, text out, through Addis AI (Amharic, Afaan Oromo). *(code done, not yet run against Supabase/AfroMessage)*
- [x] `POST /api/guide`: chat with a fixed safety system prompt and the services list as context; replies in her language; returns `{reply, suggestedServiceIds, showSOS}`. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Guide rules: ask if she is safe; danger → showSOS; injury or sexual assault → health or one-stop center; justice → legal aid; talk → counseling; leave home → shelter; never blame; always offer a human service. *(code done, not yet run against Supabase/AfroMessage)*
- [x] Urgency label (high, medium, low) added to each new report for the dashboard. *(code done, not yet run against Supabase/AfroMessage)*

**Prompt:**
```text
Read docs/SPEC.md first. In web/, add POST /api/stt that sends an uploaded audio file to the Addis AI speech-to-text API (key from env) and returns text. Add POST /api/guide: a chat endpoint with the guide rules from docs/SPEC.md as the system prompt and the nearby services as context. It replies in the user's language and returns JSON {reply, suggestedServiceIds[], showSOS}. After POST /api/reports saves a report, label its urgency high, medium or low with the same model.
```

**Done when:** “ባለቤቴ ይደበድበኛል” gets a calm Amharic reply suggesting legal aid and a one-stop center, and a voice note comes back as text.

---

## Track D — Dashboard, tracking page and data (person D)

**Delivers:** the caseworker website, the live tracking page for trusted contacts, the services list and the translations.

**Uses:** Next.js pages in `web/`, Tailwind + shadcn/ui, Supabase Auth (staff login), Supabase Realtime (live updates), maplibre-gl with OpenFreeMap, Overpass Turbo (overpass-turbo.eu) for OpenStreetMap data.

### D1. Services data and translations
- [x] Export police stations, hospitals and clinics in Addis Ababa from Overpass Turbo. *(`npm run export:osm` → `docs/services.candidates.json`, 262 unchecked places)*
- [ ] Add by hand: one-stop centers, legal aid offices, counseling centers, shelters, women's associations.
- [ ] Check each place: name, category, address, phone, opening hours, GPS point; keep 20–30 good ones in `docs/services.json`.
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

**Delivers:** the legal assistant: law knowledge in Neon, a Python service that answers from it, and the anonymous "Ask a lawyer" path.

**Uses:** Python, FastAPI + Uvicorn, Neon PostgreSQL + pgvector, psycopg + pgvector, sentence-transformers with BGE-M3 (or a smaller multilingual model), PyMuPDF, pytesseract with the Amharic pack, groq SDK, pydantic, Addis AI translate.

### E1. Law knowledge
- [ ] Get the official texts: Criminal Code 414/2004, Revised Family Code 213/2000, Constitution Art. 35 (English and Amharic). *(Not done: put the PDFs in `rag/laws/`. Until then `rag/data/seed_articles.json` has 15 short starter summaries, not lawyer-approved.)*
- [x] Turn PDFs into clean text (OCR for scanned Amharic) and split by article. *(`rag/ingest.py` + `safeher_rag/articles.py`; English, Amharic and Ethiopic numerals tested; not yet run on the real PDFs.)*
- [x] Neon table `law_chunks` (source, law_name, article, title, language, content, version, approved, embedding vector(1024), search text) with HNSW and text indexes. *(`rag/schema.sql`; not yet created in Neon.)*
- [x] Ingestion script: embed every article and load it; lawyer notes go in the same table with `source = lawyer_note`.

**Prompt:**
```text
Read docs/SPEC.md first. Create rag/ (Python, FastAPI). Write ingest.py that reads law PDFs with PyMuPDF (pytesseract with lang amh for scanned pages), splits text by article, embeds with sentence-transformers BAAI/bge-m3 (normalized), and inserts into a Neon table law_chunks with a pgvector vector(1024) column, an HNSW cosine index and a tsvector column. Connection string from env.
```

**Done when:** searching "my husband beats me" returns Criminal Code Art. 564 near the top.

### E2. Ask endpoint
- [x] `POST /ask`: danger check → embed question → top 5 approved chunks (lawyer notes first) → score threshold.
- [x] Good match: Groq answers with a strict prompt (only these articles, her language, simple words, cite articles, disclaimer).
- [x] No good match: return fallback so the app shows nearby legal aid and "Ask a lawyer".
- [x] If Groq's Amharic or Oromo is weak: answer in English, translate with Addis AI. *(In the Next.js route; checked live in Amharic.)*
- [x] Next.js `POST /api/rights/ask` calls the Python service; the app never calls it directly.

**Prompt:**
```text
Read docs/SPEC.md first. In rag/, add FastAPI POST /ask {text, lang}: if the text signals immediate danger return {type: "sos"}; embed with bge-m3; query law_chunks where approved ordered by lawyer notes first then cosine distance, limit 5; drop rows below THRESHOLD from env; if none return {type: "fallback"}; else call Groq chat with a system prompt that allows only the given articles, answers in lang, cites law and article, never predicts punishments or outcomes, and ends with "General information, not legal advice." Return {type: "answer", text, citations}.
```

**Done when:** a question in Amharic gets an Amharic answer citing the right article, and an unrelated question returns the fallback.

### E3. Ask a lawyer and quality
- [x] Supabase table `legal_questions` (code, language, question, AI answer, status, lawyer answer, answered_by); no user ID; lawyer role only.
- [x] Endpoints: send question (returns Q-code), check by code, lawyer answers; phone numbers stripped from the text.
- [x] App: rights chat screen, "Ask a lawyer", "Check my question"; dashboard: legal questions inbox. *(Not yet tested on a phone.)*
- [ ] 50 test questions with lawyer-approved answers; run them after every change and tune the threshold. *(Started: 24 questions in `rag/data/test_questions.json` and `rag/eval.py` with a threshold sweep. Needs a lawyer and a run with BGE-M3.)*

**Done when:** a question with no match goes to the dashboard, the lawyer answers, and the answer shows on the phone by code.

---

## Final phase — Everyone: connect, test and demo

**Goal:** the full demo works every time, on a weak network, with real phones.

**Uses:** 2 real Android phones with SIM and airtime, a laptop with the dashboard, a mobile hotspot, a screen recorder, your pitch slides.

**Checklist:**
- [ ] Switch the app and dashboard from mock data to the real API everywhere.
- [ ] Demo mode: emergency contact = a teammate's or judge's phone; never 991.
- [ ] Turn off battery optimization for SafeHer on the demo phone; test SOS after the phone has been locked for a long time.
- [ ] Test every trigger 10 times (SOS button, power button, voice); fix anything that fails more than once.
- [ ] Demo data: 20–30 services, a few sample reports in different statuses, one caseworker account.
- [ ] Privacy check: no SMS, recordings, reports or notifications left on the phone.
- [ ] Before the demo, open the Supabase project and run a test so the free project is awake.
- [ ] Record a backup video of the full demo.
- [ ] Pitch slides: problem, solution, live demo, Track 1 coverage, architecture, safety and privacy, roadmap (iOS, USSD, Telegram, offline maps, NGO partners), team SafeHer.
- [ ] Rehearse the demo script from the MVP spec until it runs without a mistake.

**Prompt:**
```text
Read docs/SPEC.md first. Review the whole safeher repo for: secrets committed to git, sensitive data stored unencrypted on the phone, missing permission handling, crashes when location or internet is off, and any path where SOS could make a sound or show a notification. List each problem with file and line, then fix them one by one.
```

**Done when:** the team runs the full demo 5 times in a row without a failure, and the backup video is saved.
