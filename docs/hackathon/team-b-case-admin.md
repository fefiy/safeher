# Team B: Case admin (frontline) + survivor

Read [00-shared-contract.md](00-shared-contract.md) first.

**You build:** the SafeHer case admin's work from start to end (queue → take case → needs → organisation → consent → referral), plus the message threads both case admins and survivors use.
**Your branch:** `feat/case-admin`

**While A does the foundation (09:00–09:45):** read `lib/portal.ts`, `app/portal/actions.ts`, `app/portal/cases/[code]/page.tsx`, `lib/my-cases.ts` and `lib/case-plan.ts`. These are the files you will change.

---

## B1. Messages (10:00–11:00). Team C needs this, so push by 11:00

1. `lib/messages.ts` (`import 'server-only'`), with the functions from the contract:
   - `listThread`: select from `case_messages` with the user's own Supabase client (RLS does the filtering), ordered by `created_at`. Set `senderLabel`:
     - "You" for your own messages;
     - otherwise "Case worker", "Survivor", or the organisation's name.

     Never show staff full names to the survivor.
   - `sendMessage`: trim the text, 1–2000 characters, rate limit it with `lib/rate-limit.ts`, then insert. Then add a `notifications` row of type `message_received`:
     - **survivor thread:** if the survivor sent it, notify the assigned case admin (`reports.case_manager_id`); if staff sent it, notify the survivor;
     - **organisation thread:** if the case admin sent it, notify the staff of that organisation; otherwise notify the case admin.

     Put no text in the notification.
   - `markThreadRead`: set `read_at` on messages from the other side.
2. `components/cases/thread.tsx`:
   - a client component: the list, a textarea and a Send button, posting through a server action in `app/portal/actions.ts` (or the `/my-cases` one for survivors);
   - subscribe to Realtime on `case_messages` filtered by `report_id` and call `router.refresh()`, the same pattern as `realtime-refresh.tsx`.
3. Push and merge to `dev` straight away, and tell C.

**Done when:** two browsers (survivor and case admin) exchange messages on one case with no reload.

## B2. Case queue (11:00–12:30)

`lib/portal.ts`:
- `seesWholeCases(role)` → `case_manager | sysadmin` (delete the `frontline` branch).
- Case admins have no `org_id`. Make sure no query in the case-admin path needs one.

`app/portal/page.tsx`:
- **New** tab: `consent = 'want_help'` and `case_manager_id is null`, sorted by `priority` (critical first), then `health_deadline`, then `created_at`. Show the case code, priority badge, 72-hour countdown (`components/cases/countdown.tsx`), needs and age. Never show story text in the list.
- **Mine** tab: `case_manager_id = me`.
- **Take case**: an action that sets `case_manager_id = me` only if it is still null, so two admins can't both take it. It adds a `case_events` row `{ type: 'case_taken' }` and refreshes.

**Done when:** a survivor's new request appears for both case admins, and once one takes it, it leaves the other's New tab.

## B3. Needs → organisation → consent → send (13:30–15:30)

`app/portal/cases/[code]/page.tsx` (case admin view):
1. **Needs:** confirm or add needs; this reuses the existing "suggest need". Each need is a row.
2. **Pick an organisation** for each need: a dropdown of services where:
   - `review_status = 'approved'` and `active`;
   - the organisation is `verified` and `needs` contains this need;
   - 24-hour services come first when the priority is critical.
3. **Consent check** for each need:
   - if `consents` has a live row for this need, show which fields will be shared and allow **Send**;
   - if not, a **Ask her for consent** button posts a fixed message to the survivor thread: "We'd like to refer you for {need}. Open your case to choose what to share." The survivor grants consent in B4.
4. **Send** updates or inserts the referral (`service_id`, `need`, `priority`, `status: 'sent'`, `added_by: 'staff'`, `created_by: me`) and adds a `notifications` `referral_received` row for that organisation's staff.
5. Page layout:
   - left: case summary, through `get_case_for_staff`;
   - middle: referrals, each with its status and an expandable `<Thread referralId={r.id}>`;
   - right: the survivor thread `<Thread referralId={null}>`.

**Done when:** a health referral reaches `health@safeher.test` showing only the fields she consented to.

## B4. Survivor side (15:30–16:30)

`app/my-cases/[code]/page.tsx`:
- Add a "Messages with your case worker" section with `<Thread referralId={null}>`.
- Consent per need: a checkbox for each field (`what_happened`, `when`, `injuries`, `description`, `name`, `location`), with Grant and Revoke. The existing consent actions in `app/my-cases/actions.ts` may cover this; extend them if not.
- She sees the referral status ("Sent to a health service", "Accepted"…), never the organisation threads.
- Unread badge: count `case_messages` where `read_at is null` and the sender isn't her, and show it in the case list.

**Done when:** she grants health consent from the page and the case admin can then press Send.

## B5. Walk-ins and onward requests (16:30–17:15)

- `/portal/intake`: the existing intake, restricted to `case_manager`. It creates the case with `source = 'staff'`, `case_manager_id = me`, and shows the link code once so she can claim it later.
- On the case page, list referrals with `added_by = 'provider'`:
  - `status = 'suggested'` (normal request from an organisation): **Approve and send** (consent check as in B3) or **Decline**;
  - `urgent = true` (already sent by the organisation): show a red "Urgent referral sent by {org}" banner and an **Acknowledge** button that adds a `case_events` row.

## Test checklist
- [ ] A survivor can't read an organisation thread (try selecting it in the browser console, which is RLS-checked).
- [ ] A second case admin's Take fails cleanly when the case is already taken.
- [ ] Send is disabled when there's no consent for that need.
- [ ] Notifications contain no message text.
