# SafeHer (Silent Shield) — MVP Specification

**Team:** SafeHer · **Hackathon:** BRUH-Enat 2026 · **Track:** 1 — Reporting GBV & Accessing Support

SafeHer (Silent Shield) is an Android app that helps women in Ethiopia report abuse confidentially, get guided to the right support in their own language, learn their rights under Ethiopian law, and call for help silently when in danger.

---

## 1. Users

- **Women and girls** in Ethiopia (Addis Ababa for the prototype), speaking English, Amharic, Afaan Oromo, or Tigrinya.
- **Caseworkers and service providers** (health, legal, psychosocial, protection) using a web dashboard.
- **Lawyers / legal partners** answering anonymous legal questions.
- **Trusted contacts** receiving alerts and a live-tracking link.

**Platform:** Android first (React Native CLI, bare, no Expo). iOS blocks automatic SMS, calls, and background listening, so it moves to the roadmap.

---

## 2. Track 1 coverage

| Track 1 requirement | Covered by |
|---|---|
| Secure, confidential GBV reporting platform | M1 Confidential reporting, M5 Safety design |
| Connect survivors to legal, healthcare, psychosocial, and protection services | M3 Referral, M6 Dashboard, M7 Know your rights |
| AI assistant guiding women on where and how to seek help | M2 AI help guide, M7 Know your rights |
| Survivor safety protocols | M4 Emergency SOS, M5 Safety design |
| Mobile / web prototype | Android app + web dashboard |

---

## 3. MVP features

### M1. Confidential reporting
- Anonymous by default; phone number is used only for alerts and never shown on reports.
- Report form: abuse type (`physical`, `sexual`, `emotional`, `economic`, `online`), when (`occurred_at`), where (`location`, optional), `description`, photos/audio evidence.
- Voice report in Amharic or Afaan Oromo, transcribed by Addis AI; she reviews the text before sending.
- Evidence stored encrypted on the server (private `evidence` bucket), never in her phone gallery.
- Consent choice: `"record_only"` ("Only record it") or `"want_help"` ("I want help").
- Unique case code (e.g. `SS-4821`) to check status later without logging in.

### M2. AI help guide
- Chat or voice in English (`en`), Amharic (`am`), Afaan Oromo (`om`), or Tigrinya (`ti`).
- Asks gentle questions: Are you safe now? Are you hurt? What help do you need?
- Guides: immediate danger → SOS (`showSOS: true`); injury/sexual assault → health facility or one-stop center; justice → legal aid and police; talk → counseling; leave home → shelter.
- Safety rules: never blames, never acts as a counselor, always offers a human service, goes straight to SOS on any sign of danger.

### M3. Services map and referral
- Map (MapLibre + OpenFreeMap, free, no API key) of 20–30 checked places in Addis Ababa: `health`, `legal`, `psychosocial`, `protection`.
- Each place: name, category, address, phone, opening hours, **Call**, **Directions** (opens Google Maps app link), **Request help** (sends her report to that service, with consent).

### M4. Emergency SOS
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

### M5. Safety design
- App opens straight to Home (no PIN on opening; calculator disguise can come later).
- Quick-exit button on every screen that closes the app instantly.
- No traces: no history, gallery files, or notifications; sensitive local secrets encrypted (`react-native-encrypted-storage`); she can delete everything.
- Short PIN used only to cancel SOS / confirm "I'm safe".
- Auto-lock after 1 minute (inactivity clears transient state).

### M6. Caseworker dashboard and tracking page (web)
- Staff login (Supabase Auth); each service organization sees only cases referred to it.
- Reports inbox with AI urgency label (`high`, `medium`, `low`).
- Case status: `received` → `contacted` → `supported` → `closed` (she sees it with her case code).
- Live alerts map with location trail and audio player (Supabase Realtime).
- Public tracking page `/t/[token]` for trusted contacts; shows "She is safe" and stops when she is safe.
- Legal questions inbox for lawyers (M7).

### M7. Know your rights (AI legal assistant, RAG)
- She asks a legal question in her own words; the answer comes from Ethiopian law with the article cited.
- **Knowledge:** Criminal Code (Proclamation 414/2004), Revised Family Code (213/2000), Constitution Art. 35, split by article, plus short lawyer-approved notes ranked first.
- **Answer:** simple language in her language, tappable article citation, next steps, and `"General information, not legal advice."`
- **Rules:** answers only from retrieved articles; never guesses punishments or outcomes; danger → SOS first.
- **Fallback:** score below threshold → nearby free legal aid (Call, Directions) or **Ask a lawyer anonymously** (`Q-7315`, no user ID, no SMS/notification, lawyer answers in dashboard).

---

## 4. Tech stack and architecture

- **Mobile app:** React Native CLI (bare, TypeScript, Android only, no Expo) + NativeWind (Tailwind CSS) + Kotlin native modules (`SosService`, `SmsManager`, silent call, `FusedLocationProviderClient`, `AudioRecord`, `sherpa-onnx`).
- **Web dashboard + API:** Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui).
- **Main DB & storage:** Supabase (PostgreSQL + PostGIS, private `evidence` Storage bucket, Realtime, Auth).
- **Legal RAG service:** Python + FastAPI + Neon PostgreSQL (`pgvector`) + `BAAI/bge-m3` + Groq LLM.
- **External APIs:** AfroMessage (SMS/OTP), Addis AI (Amharic & Afaan Oromo STT, optional translation), OpenFreeMap + MapLibre (free, no API key).

```text
Android app (React Native + Kotlin)
   │  SMS + silent call go directly from the phone (offline)
   ▼
Next.js API (Vercel) ──► Supabase (users, alerts, reports, referrals, legal_questions, files, realtime)
   │                 ──► AfroMessage (SMS/OTP)
   │                 ──► Addis AI (speech-to-text)
   └──► Python RAG service ──► Neon pgvector (law_chunks) ──► Groq LLM
Web dashboard (Next.js) ◄── Supabase Realtime
```

---

## 5. Data model

### Supabase (PostgreSQL + PostGIS, RLS enabled on every table)

| Table | Key fields |
|---|---|
| `users` | `id`, `phone` (verified), `name`, `language`, `pin_hash`, `created_at` |
| `trusted_contacts` | `id`, `user_id`, `name`, `phone`, `order` (1–3), `confirmed` |
| `alerts` | `id`, `user_id`, `trigger` (`button`/`power`/`codeword`), `status` (`active`/`safe`/`closed`), `started_at`, `ended_at`, `tracking_token` |
| `alert_locations` | `id`, `alert_id`, `location` (`geography(Point, 4326)`), `recorded_at` |
| `recordings` | `id`, `alert_id`, `report_id`, `file_path`, `chunk_no`, `transcript`, `language` |
| `reports` | `id`, `case_code`, `user_id` (nullable), `abuse_type`, `description`, `occurred_at`, `location`, `consent` (`record_only`/`want_help`), `urgency` (`high`/`medium`/`low`), `status` |
| `services` | `id`, `name`, `category` (`health`/`legal`/`psychosocial`/`protection`), `address`, `phone`, `hours`, `location` (`geography(Point, 4326)`) |
| `referrals` | `id`, `report_id`, `service_id`, `status` (`received`/`contacted`/`supported`/`closed`), `updated_at`, `note` |
| `staff` | `id`, `service_id`, `email`, `role` (`caseworker`/`lawyer`) |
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
- `POST /api/stt`, `POST /api/guide`
- `POST /api/rights/ask` (proxies to Python RAG `POST /ask`)
- `POST /api/rights/questions`, `GET /api/rights/questions/:code`, `PATCH /api/rights/questions/:id`

---

## 7. Environment variables

### `web/.env.example`
- `SUPABASE_URL` (public)
- `SUPABASE_ANON_KEY` (public)
- `SUPABASE_SERVICE_ROLE_KEY` (secret, server only)
- `AFROMESSAGE_TOKEN` (secret)
- `AFROMESSAGE_IDENTIFIER_ID` (secret)
- `AFROMESSAGE_SENDER` (secret)
- `ADDIS_AI_API_KEY` (secret)
- `GROQ_API_KEY` (help guide + urgency, secret), `GROQ_MODEL` (optional)
- `SESSION_SECRET` (signs app session tokens, secret)
- `PUBLIC_BASE_URL` (address used in SMS links)
- `RAG_SERVICE_URL` (optional; without it Know your rights always shows the legal-aid fallback)
- `RAG_SERVICE_KEY` (shared secret sent to the RAG service as `x-rag-key`)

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
