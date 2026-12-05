# Hackathon day: shared rules for all three teams

Read this file first. Then read only your own team file:

- [team-a-platform-admin.md](team-a-platform-admin.md)
- [team-b-case-admin.md](team-b-case-admin.md)
- [team-c-organisation.md](team-c-organisation.md)

## Personas and the roles they use

| Persona | `profiles.role` | Shown in the UI as | Home page |
|---|---|---|---|
| Survivor | `survivor` | — | `/my-cases` |
| General admin (SafeHer) | `sysadmin` | Admin | `/admin` |
| Organisation admin (SafeHer) | `coordinator` | Partner admin | `/admin/orgs` |
| Case admin / frontline (SafeHer) | `case_manager` (`org_id` is null) | Case admin | `/portal` |
| Organisation staff | `provider` (`org_id` and `service_type` set) | Organisation staff | `/org` |
| Not used any more | `frontline`, `org_admin` | — | — |

We don't rename enum values. The labels live in `web/lib/roles.ts`.

## Before the day (one person)

1. In the Supabase SQL editor, run `web/supabase/apply/step-1-enums.sql`, then `step-2-website.sql`.
2. Share the same `web/.env` with all three PCs. Never commit it.

## Schema contract

Team A writes this in `supabase/migrations/20261206000001_redesign.sql` and applies it at 09:45. Teams B and C build against these names from the start.

```sql
-- organizations
status text not null default 'pending' check (status in ('pending','verified','suspended'))
needs public.need[] not null default '{}'
phone text, email text
verified_by uuid references profiles(id), verified_at timestamptz

-- services
review_status text not null default 'approved' check (review_status in ('proposed','approved','rejected'))
proposed_by uuid references profiles(id), reviewed_by uuid references profiles(id), review_note text

-- referrals
urgent boolean not null default false
added_by: also allows 'provider'
-- onward referral that is NOT urgent: status 'suggested', added_by 'provider', forwarded_from = the original referral
-- onward referral that IS urgent:     status 'sent',      added_by 'provider', urgent = true, forwarded_from set

-- notification_type: new values
'message_received', 'onward_requested', 'org_verified', 'service_reviewed'

-- new table
case_messages (
  id uuid pk, report_id uuid not null -> reports on delete cascade,
  referral_id uuid null -> referrals on delete cascade,  -- null = survivor <-> case admin thread
  sender_id uuid -> profiles, body text not null check (length(body) between 1 and 2000),
  created_at timestamptz default now(), read_at timestamptz
)
```

RLS on `case_messages`:

- **Survivor:** may read and write only rows where `referral_id is null` and the report is hers.
- **Case admin** (`case_manager`, `sysadmin`): may read and write every row.
- **Provider:** may read and write only rows whose `referral_id` points to a referral for a service of their own `org_id`.

## TypeScript contract (Team A, in `lib/types.ts` and `lib/roles.ts`)

```ts
export type OrgStatus = 'pending' | 'verified' | 'suspended';
export type ReviewStatus = 'proposed' | 'approved' | 'rejected';
export interface CaseMessage { id: string; reportId: string; referralId: string | null; senderId: string; senderLabel: string; body: string; createdAt: string; readAt: string | null; mine: boolean }
// lib/roles.ts
export const ROLE_LABEL: Record<UserRole, string>;
export function isCaseAdmin(role?: UserRole | null): boolean;   // case_manager | sysadmin
export function isPartnerAdmin(role?: UserRole | null): boolean; // coordinator | sysadmin
export function isOrgStaff(role?: UserRole | null): boolean;     // provider
```

## Messages contract (Team B, pushed by 11:00)

```ts
// lib/messages.ts (server only)
listThread(reportId: string, referralId: string | null): Promise<CaseMessage[]>
sendMessage(reportId: string, referralId: string | null, body: string): Promise<{ ok: true } | { ok: false; error: string }>
markThreadRead(reportId: string, referralId: string | null): Promise<void>
// components/cases/thread.tsx
<Thread reportId={...} referralId={null | id} />
```

## Who owns which files

Edit only your own files. If you need a change in someone else's file, ask its owner.

| Team A | Team B | Team C |
|---|---|---|
| `supabase/migrations/20261206*`, `lib/roles.ts`, `lib/types.ts`, `lib/guards.ts`, `lib/services.ts`, `lib/i18n/dictionaries.ts`, `lib/i18n/sections/admin.ts`, `app/admin/**`, `components/site/main-nav.tsx`, `app/layout.tsx`, `scripts/seed-demo.mjs` | `app/portal/**` (except `questions/`), `lib/portal.ts`, `app/my-cases/**`, `lib/my-cases.ts`, `lib/messages.ts`, `components/cases/**`, `lib/i18n/sections/caseAdmin.ts` | `app/org/**`, `lib/org.ts`, `app/portal/questions/**`, `app/manifest.ts`, `public/icons/**`, `public/sw.js`, `components/pwa/**`, `lib/i18n/sections/org.ts` |

## Git

- Branches off `dev`: `feat/platform-admin` (A), `feat/case-admin` (B), `feat/org-portal` (C).
- Merge into `dev` at 12:00, 15:00 and 17:00. Team A does the merges. Everyone pulls `dev` right after each merge.
- Run `npm run typecheck` before every push.

## Safety rules (from Safe by Design; keep them)

- No story text, names or abuse type in `notifications` or `case_events.data`.
- Organisations see only the fields she consented to, through `get_case_for_staff` (it also writes `access_log`).
- Organisations never see the survivor's thread or contact her directly; everything goes through the case admin.
- Every staff page needs `requireStaff([...roles])` and the staff email 2FA (`000000` works in development).

## Demo script for 17:15

1. On a phone: install the PWA ("Notes" icon), sign up as a survivor, ask for help.
2. Case admin: takes the case, sets need = health, picks a verified health organisation, sends it with her consent.
3. Health staff: accept it and send a question in the organisation thread. The case admin relays it to the survivor's thread, and she replies.
4. Health staff: urgent onward referral to police. It appears at once in the police staff inbox and in the case admin's notifications.
5. Partner admin: adds a new organisation, verifies it, adds a staff account; that staff member proposes a service, and the partner admin approves it. It now shows in `/services`.

## If you run behind, cut in this order

Rejection notes, read receipts, suspending organisations, offline caching.
