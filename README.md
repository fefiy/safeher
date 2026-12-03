# SafeHer (Silent Shield)

Confidential GBV reporting, multilingual AI help guide, services map, legal rights RAG, and silent emergency SOS for women in Ethiopia.

## Repository layout

- `docs/` — [SPEC.md](docs/SPEC.md) (single source of truth) and [PHASES.md](docs/PHASES.md) (build checklist)
- `web/` — Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui) dashboard & API routes
- `mobile/` — React Native CLI (TypeScript, Android-only, NativeWind / Tailwind CSS, Kotlin SOS modules)
- `rag/` — Python FastAPI legal rights RAG service (Track E)

## Quick start

### 1. Web (`web/`)

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. Health endpoint: `GET http://localhost:3000/api/health`.

### 2. Mobile (`mobile/`)

```bash
cd mobile
cp .env.example .env
npm install
```

Set `API_BASE_URL` in `mobile/.env` (or `mobile/src/config.ts`):
- Android emulator: `http://10.0.2.2:3000`
- Real Android phone on the same Wi-Fi: `http://<YOUR_LAPTOP_LAN_IP>:3000` (or use `adb reverse tcp:3000 tcp:3000` with `http://localhost:3000`)

Run on Android:

```bash
npx react-native run-android
```

### Mobile app structure (Track A)

- `mobile/src/screens/` — signup (language → phone → OTP → PIN → contacts → permissions), Home, Report, Check my case, Services map, Help guide, SOS settings
- `mobile/src/api/` — API client; imports the shared contract from `web/lib/contract.ts`
- `mobile/src/sos/SOS.ts` — wrapper for Track B's Kotlin `SosModule` (a silent stub until it exists)
- `mobile/src/i18n/locales/` — `en`, `am`, `om`, `ti` (am/om/ti are drafts for native-speaker review)

`USE_MOCK_API=true` (default in `mobile/.env`) runs the app on the mock API, where the OTP code is always `123456`. Set it to `false` once the Track C endpoints exist. After changing `.env`, restart Metro with `npx react-native start --reset-cache`.

### SOS service (Track B)

Kotlin code in `mobile/android/app/src/main/java/org/safeher/app/sos/`:

- `SosService` — always-on foreground service: power button ×3 in 2 s, 5 s PIN cancel, silent SMS, `POST /api/alerts`, silent call chain, 15 s audio chunks, location every 30 s, "I'm safe"
- `SosModule` — the bridge used by `mobile/src/sos/SOS.ts` (event `SafeHerSos`)
- `BootReceiver` — restarts the service after a reboot

Test it with **SOS settings → Test mode**: save a teammate's number, then use *Send test SMS* / *Test silent call* (B1). Never use 991; the app refuses it. Turn off battery optimisation from the same screen. 
**Voice code word (B3, beta).** On-device only (sherpa-onnx Silero VAD + CAM++ speaker model, MFCC + DTW for the word); no audio is stored or sent.

1. `cd mobile && npm run voice:fetch` — downloads the pinned sherpa-onnx v2.0.1 AAR and models (~67 MB, SHA-256 checked, gitignored). Without them the app still builds and the feature shows as unavailable.
2. In the app: SOS settings → Voice code word → record the word 5 times → use **Test it** to see the word/voice scores against the thresholds.
3. Maths tests (no phone needed): `cd mobile/android && ./gradlew :app:testDebugUnitTest`.

The listener runs only while the SOS service has microphone access (open the app once after a reboot), pauses during an alert and while recording the word.

**SMS: phone first, AfroMessage as backup.** When the SMS permission is given, every text to contacts goes silently from her own SIM: the "you were added" confirmation, the SOS location and tracking link, and "I'm safe". The phone waits for Android's "sent" result, and only the numbers that failed (no airtime, no signal) go through AfroMessage. Without the SMS permission, AfroMessage sends everything as before. The OTP code still comes from AfroMessage. Known limit: texts sent this way appear in the phone's SMS "Sent" list.

### Backend (Track C)

- Database: `web/supabase/migrations/` — run with the Supabase CLI (`supabase link`, then `supabase db push`), or paste the SQL into the Supabase SQL editor. Then load services: `cd web && npm run seed:services`.
- API: `web/app/api/**/route.ts`; server-only code in `web/lib/server/` (Supabase service role, AfroMessage, Addis AI, Groq).
- Add `SESSION_SECRET` (and optionally `PUBLIC_BASE_URL`) to `web/.env` — see `web/.env.example`.
- Tests: `cd web && npm test`.
- Point the app at it: `USE_MOCK_API=false` and `API_BASE_URL=http://<laptop-ip>:3000` in `mobile/.env`.

### Dashboard and tracking page (Track D)

- Caseworker dashboard: `/dashboard` (cases inbox, case page with status and evidence, live alerts map). Tracking page for trusted contacts: `/t/[token]`.
- Try it without Supabase: set `DASHBOARD_DEMO=true` in `web/.env`, run `npm run dev`, open `http://localhost:3000/dashboard` (any email/password) and `http://localhost:3000/t/demo-track-token-01`.
- Add a staff member: create the user in Supabase → Authentication, then in the SQL editor:
  `insert into staff (id, service_id, email, role) values ('<auth user id>', (select id from services where slug = '<service slug>'), '<email>', 'caseworker');`
- Services list: `npm run export:osm` writes unchecked OpenStreetMap places to `docs/services.candidates.json`. Check each one, copy 20–30 good ones into `docs/services.json`, then `npm run seed:services`.

### Know your rights (Track E)

- Python RAG service in `rag/` (FastAPI + Neon pgvector + BGE-M3 + Groq). Setup, loading the law and tuning: [rag/README.md](rag/README.md).
- Web: `POST /api/rights/ask` (proxies to the service; falls back to nearby free legal aid when it is off), `POST /api/rights/questions` (anonymous "Ask a lawyer", returns a `Q-` code), `GET /api/rights/questions/:code`, `PATCH /api/rights/questions/:id` (lawyers).
- Dashboard: lawyers sign in and see only **Legal questions** (`/dashboard/questions`). Add a lawyer like a caseworker, with `role = 'lawyer'` (`service_id` can be null).
- App: Home → Know your rights (answers with tappable article citations), Ask a lawyer, Check my question.

## Theme & design tokens

Both `web/` and `mobile/` use centralized pastel theme variables with full Light and Dark mode support:
- Web CSS variables: `web/app/globals.css`
- Mobile color variables: `mobile/src/theme/colors.ts` and `mobile/global.css`
