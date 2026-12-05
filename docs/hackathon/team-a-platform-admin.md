# Team A: Platform admin (General admin + Partner admin)

Read [00-shared-contract.md](00-shared-contract.md) first.

**You build:** the foundation everyone else depends on, plus the SafeHer admin pages that verify organisations, create staff accounts and approve services.
**Your branch:** `feat/platform-admin`
**You also:** do the merges into `dev`.

---

## A1. Foundation (09:00–09:45). B and C wait for this

1. Create `web/supabase/migrations/20261206000001_redesign.sql` exactly as in the schema contract:
   - the new columns on `organizations`, `services` and `referrals`;
   - widen the `referrals.added_by` check to `('survivor','triage','staff','provider')`;
   - `alter type public.notification_type add value if not exists ...` for the 4 new values;
   - the `case_messages` table, its index `(report_id, referral_id, created_at)`, its RLS policies, and `alter publication supabase_realtime add table public.case_messages`;
   - `update services set review_status = 'approved'` and `update organizations set status = 'verified'` for the rows that already exist.
2. Apply it: paste it into the Supabase SQL editor, or run `supabase db push` if you use the CLI.
3. `lib/types.ts`: add `OrgStatus`, `ReviewStatus` and `CaseMessage`, and the new fields on the organisation and service types.
4. New file `lib/roles.ts` with `ROLE_LABEL`, `isCaseAdmin`, `isPartnerAdmin` and `isOrgStaff`.
5. `lib/guards.ts`: `requireStaff()` sends `provider` to `/org`, `coordinator` to `/admin/orgs`, `case_manager` to `/portal`, and `sysadmin` to `/admin`.
6. Split the i18n: create `lib/i18n/sections/admin.ts`, `caseAdmin.ts` and `org.ts`, each exporting an object with English strings. Spread them into `en` in `dictionaries.ts` as `admin`, `caseAdmin` and `org`. Commit this before anyone else starts, so nobody else edits `dictionaries.ts`.
7. `scripts/seed-demo.mjs`:
   - drop `frontline`, `orgadmin` and `casemanager@…` (the Gandhi version);
   - add:
     - `caseadmin@safeher.test` (case_manager, org null)
     - `partner@safeher.test` (coordinator, org null)
     - `health@safeher.test` (provider, Gandhi, health)
     - `police@safeher.test` (provider, police, police)
     - `lawyer@safeher.test` (provider, EWLA, legal)
     - `admin@safeher.test` (sysadmin)
   - set the seeded organisations to `status = 'verified'` and fill in `needs`;
   - run `node --env-file=.env scripts/seed-demo.mjs`.
8. `npm run typecheck`, push, merge to `dev`, and tell B and C to pull.

**Done when:** every seed account logs in (2FA code `000000`) and lands on its home page.

## A2. Organisations (10:00–12:00)

Route: `app/admin/orgs/page.tsx` and `app/admin/orgs/[id]/page.tsx`. Guard: `requireStaff(['coordinator'])` (sysadmin passes automatically).

- **List:** name, type, needs (as badges), status, staff count. Filters for status and need.
- **Add organisation:** a form with name, type, region, phone and email that inserts with `status = 'pending'`.
- **Detail page:**
  - need checkboxes: health, psychosocial, legal, police, protection, shelter, livelihood;
  - **Verify**, which sets `status = 'verified'`, `verified_by` and `verified_at`;
  - **Suspend**.
- Put the server actions in `app/admin/actions.ts`. Use the service-role client from `lib/server/supabase.ts` only after the guard has passed.
- `verified_by` and `verified_at` are the audit trail. No extra table is needed.

**Done when:** you create "Test Clinic", tick health and verify it, and it shows as verified.

## A3. Staff accounts (12:00–13:30)

Route: `app/admin/orgs/[id]/staff/page.tsx`.

- List the organisation's staff (`profiles` where `org_id = id`).
- An "Add staff" form with full name, email and service type (pre-filled from the organisation's first need).
- The server action:
  - refuses if the organisation isn't `verified`;
  - calls `auth.admin.createUser({ email, password: random, email_confirm: true, user_metadata: { full_name } })`;
  - upserts `profiles { role: 'provider', org_id, service_type }`;
  - shows the password **once** on the page and never logs it.
- Add a "Remove" button that sets `org_id = null` and `role = 'survivor'` (simple offboarding).

**Done when:** the new staff member logs in, passes 2FA and reaches `/org`.

## A4. Service approval (14:00–15:30)

Route: `app/admin/services/page.tsx`.

- A queue of `review_status = 'proposed'`, showing the organisation name and every field.
- **Approve** sets `review_status = 'approved'`, `reviewed_by` and `active = true`. **Reject** needs a note.
- Notify the proposer with `notifications` type `service_reviewed` (no other text).
- `lib/services.ts`: every public query adds `review_status = 'approved'`, `active = true`, and an organisation that is `verified` (or has no organisation, for the old mobile rows).

**Done when:** a service Team C proposes is missing from `/services`, then appears there after you approve it.

## A5. Navigation, stats and cleanup (15:30–17:00)

- `components/site/main-nav.tsx`:
  - survivor: My cases, Services, Rights
  - case_manager: Cases
  - provider: Organisation
  - coordinator: Organisations, Services to review
  - sysadmin: all of the above plus Stats
- `app/admin/page.tsx`: counts of pending organisations, proposed services and open cases.
- Move `app/portal/stats` → `app/admin/stats` (ask B before deleting from `/portal`).
- Hide the `/ussd` and `/dashboard` links. **Don't delete the mobile API routes.**
- `app/layout.tsx`: add the `<link rel="apple-touch-icon">` and the theme-color meta that Team C asks for.
- Do the merges at 12:00, 15:00 and 17:00.

## Test checklist
- [ ] A partner admin cannot open `/portal/cases/*` (no case access).
- [ ] A provider cannot open `/admin/*`.
- [ ] A suspended organisation's services disappear from `/services`.
- [ ] Staff cannot be added to an unverified organisation.
