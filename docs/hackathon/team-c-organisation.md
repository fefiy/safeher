# Team C: Organisation staff + Ask a lawyer + PWA

Read [00-shared-contract.md](00-shared-contract.md) first.

**You build:**
- the home-screen app (PWA);
- the organisation staff area at `/org`: incoming referrals, statuses, talking with the case admin, onward referrals, proposing services;
- keeping Ask a lawyer working.

**Your branch:** `feat/org-portal`

**While A does the foundation (09:00–09:45):** make the icons (C1 step 1). Read `app/portal/cases/[code]/page.tsx`, `app/portal/questions/*` and the `get_case_for_staff` function in `supabase/migrations/20261202000003_website_rls.sql`.

---

## C1. PWA (10:00–11:00). No dependencies

1. Icons in `public/icons/`: `icon-192.png`, `icon-512.png`, `maskable-512.png` and `apple-touch-icon.png` (180×180). Use a **neutral notebook icon**, with no SafeHer logo and nothing purple or ribbon-like, so it is safe on a shared phone.
2. `app/manifest.ts` (Next.js metadata route):
   ```ts
   export default function manifest(): MetadataRoute.Manifest {
     return { name: 'Notes', short_name: 'Notes', start_url: '/', display: 'standalone',
       background_color: '#ffffff', theme_color: '#ffffff', icons: [/* the 3 icons, maskable marked */] };
   }
   ```
   Check `web/AGENTS.md` and `node_modules/next/dist/docs` for the Next 16 API before writing it.
3. `public/sw.js`:
   - cache `/`, `/services` and `/offline` on install;
   - for pages, use the network first and fall back to the cache;
   - **never cache** `/my-cases`, `/portal`, `/org`, `/admin` or `/api/*`.
4. `components/pwa/register-sw.tsx`: a client component that registers `/sw.js` in production only. Ask A to mount it in `app/layout.tsx` together with the apple-touch-icon link and the theme-color meta.
5. `app/offline/page.tsx`: "You're offline", plus the 991 and 7711 helpline links (`tel:`).

**Done when:** Chrome DevTools → Application shows a valid manifest, and on an Android phone "Install app" puts a "Notes" icon on the home screen that opens full-screen.

## C2. Organisation inbox (11:00–13:00)

`lib/org.ts` (`server-only`):
- `listOrgReferrals(staff)`: referrals whose `services.org_id = staff.profile.org_id` and whose `status` isn't `suggested`, urgent first, then `priority`, then `due_at`. Return the case code, need, priority, status, due time and urgent flag. No story text.
- `getOrgReferral(staff, referralId)`: check that the referral belongs to their organisation, then call `rpc('get_case_for_staff', { p_case_code })`. That returns only the consented fields and writes `access_log`.

Pages (guard: `requireStaff(['provider'])`):
- `app/org/page.tsx`: the inbox, with tabs for New (`sent`), In progress (`accepted`/`contacted`) and Done (`completed`/`declined`).
- `app/org/referrals/[id]/page.tsx`: the consented case fields, the status, and the action buttons.
- `app/org/actions.ts`: status changes `sent → accepted → contacted → completed`, or `declined` with a reason. Each one:
  - adds a `case_events` row (`{ type: 'referral_status', data: { status } }`, no text);
  - adds a `notifications` `referral_updated` row for the case admin.

**Done when:** `health@safeher.test` sees B's referral, presses Accept, and the case admin's page updates.

## C3. Organisation thread (13:30–14:30)

- Pull `dev` to get B's `lib/messages.ts` and `<Thread>`.
- On `app/org/referrals/[id]/page.tsx`, add `<Thread reportId={...} referralId={id} />`.
- The server action for sending lives in `app/org/actions.ts` and calls `sendMessage`.

**Done when:** staff ask "Can she come tomorrow at 10?", the case admin sees it and answers, and the survivor's page shows none of it.

## C4. Onward referral (14:30–15:30)

On the referral page, a "Refer to another service" form with:
- the need;
- the target service (approved, active, verified organisation covering that need);
- a reason (a short note to the case admin, saved in `referrals.note`);
- an **Urgent: risk to life or safety** checkbox.

Action in `app/org/actions.ts`:
- **Not urgent:** insert a referral `{ status: 'suggested', added_by: 'provider', forwarded_from: id, need, service_id, created_by: me }` and notify the case admin with `onward_requested`. B's case page shows it for approval.
- **Urgent:**
  - insert `{ status: 'sent', urgent: true, priority: 'critical', added_by: 'provider', forwarded_from: id, ... }`;
  - notify the target organisation's staff (`referral_received`, `urgent: true`) **and** the case admin (`onward_requested`, `urgent: true`);
  - add a `case_events` row `{ type: 'urgent_onward' }`;
  - the target organisation sees only the need and priority until the survivor gives consent for that need.

**Done when:** an urgent police referral from health staff appears at once in `police@safeher.test`'s inbox and as a red notification for the case admin.

## C5. Propose a service (15:30–16:30)

`app/org/services/page.tsx`:
- A list of the organisation's services with status badges (proposed / approved / rejected plus the note).
- A form with name, category (need), description, address, phone, hours and a 24h flag; location is optional. It inserts with `org_id = my org`, `review_status = 'proposed'`, `active = false` and `proposed_by = me`.
- Editing an approved service sends it back to `proposed`.

**Done when:** the proposal appears in A's `/admin/services` queue, and after approval it shows in `/services`.

## C6. Ask a lawyer (16:30–17:15)

- `app/portal/questions/*`: the guard must allow `provider` with `service_type = 'legal'` (in addition to `sysadmin`).
- In `/org`, when `service_type = 'legal'`, show a "Legal questions" link with the open-question count.
- Test from start to end: a survivor asks at `/rights` → the lawyer answers → the survivor sees the answer at `/rights/questions/[code]`.

## Test checklist
- [ ] Police staff cannot open a health organisation's referral (change the id in the URL and check that you get a 404).
- [ ] Opening a referral writes an `access_log` row.
- [ ] Organisation staff can't see the survivor thread or her name, unless she consented to `name`.
- [ ] The installed PWA shows "Notes", and its home-screen icon gives no hint of SafeHer.
- [ ] The service worker serves no cached `/org` or `/my-cases` pages after logout.
