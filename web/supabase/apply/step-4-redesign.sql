-- Step 4: paste into Supabase → SQL Editor and Run (after steps 1–3).
-- Generated from migrations 20261206*. Do not edit; edit the migrations instead.

-- ===== migrations/20261206000001_redesign.sql =====
-- SafeHer hackathon redesign (Team A, see docs/hackathon/00-shared-contract.md).
-- Organisations get a verification status, services a review status, referrals an urgent
-- flag and provider onward referrals, and cases a message thread (case_messages).
-- Run after the website migrations (supabase/apply step-1, step-2, step-3).

-- ---------------------------------------------------------------------------
-- New notification types. Not used in this file (new enum values cannot be used in
-- the same transaction that adds them).
-- ---------------------------------------------------------------------------
alter type public.notification_type add value if not exists 'message_received';
alter type public.notification_type add value if not exists 'onward_requested';
alter type public.notification_type add value if not exists 'org_verified';
alter type public.notification_type add value if not exists 'service_reviewed';

-- ---------------------------------------------------------------------------
-- Organisations
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'verified', 'suspended')),
  add column if not exists needs public.need[] not null default '{}',
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists verified_by uuid references public.profiles (id) on delete set null,
  add column if not exists verified_at timestamptz;

-- Organisations that already exist were set up by SafeHer, so they count as verified.
update public.organizations set status = 'verified', verified_at = coalesce(verified_at, now())
where status = 'pending';

-- ---------------------------------------------------------------------------
-- Services
-- ---------------------------------------------------------------------------
alter table public.services
  add column if not exists review_status text not null default 'approved'
    check (review_status in ('proposed', 'approved', 'rejected')),
  add column if not exists proposed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists review_note text;

update public.services set review_status = 'approved' where review_status is distinct from 'approved';
create index if not exists services_review_idx on public.services (review_status) where review_status = 'proposed';

-- Public directory: approved, active services of a verified organisation (or of none,
-- for the mobile app's older rows).
drop policy if exists "web: active services are public" on public.services;
create policy "web: active services are public" on public.services
  for select to anon, authenticated using (
    active
    and review_status = 'approved'
    and (
      org_id is null
      or exists (select 1 from public.organizations o where o.id = org_id and o.status = 'verified')
    )
  );

-- ---------------------------------------------------------------------------
-- Referrals: urgent flag, and providers may add onward referrals
-- ---------------------------------------------------------------------------
alter table public.referrals add column if not exists urgent boolean not null default false;
alter table public.referrals drop constraint if exists referrals_added_by_check;
alter table public.referrals
  add constraint referrals_added_by_check
  check (added_by in ('survivor', 'triage', 'staff', 'provider'));

-- ---------------------------------------------------------------------------
-- Case messages
--   referral_id null  = the survivor <-> case admin thread
--   referral_id set   = the case admin <-> organisation thread for that referral
-- ---------------------------------------------------------------------------
create table if not exists public.case_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  referral_id uuid references public.referrals (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists case_messages_thread_idx
  on public.case_messages (report_id, referral_id, created_at);

alter table public.case_messages enable row level security;
grant select, insert on public.case_messages to authenticated;
grant update (read_at) on public.case_messages to authenticated;

-- Who may use a thread: survivor (her own case, survivor thread only), case admin (all),
-- provider (threads of referrals to a service of her own organisation).
create or replace function public.can_use_thread(r_id uuid, ref_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    public.my_role() in ('case_manager', 'sysadmin')
    or (ref_id is null and public.is_my_report(r_id))
    or (
      ref_id is not null
      and public.my_role() = 'provider'
      and exists (
        select 1
        from public.referrals rf
        join public.services s on s.id = rf.service_id
        where rf.id = ref_id and rf.report_id = r_id and s.org_id = public.my_org()
      )
    )
$$;

drop policy if exists "web: read case messages" on public.case_messages;
create policy "web: read case messages" on public.case_messages
  for select to authenticated using (public.can_use_thread(report_id, referral_id));
drop policy if exists "web: write case messages" on public.case_messages;
create policy "web: write case messages" on public.case_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.can_use_thread(report_id, referral_id));
drop policy if exists "web: mark case messages read" on public.case_messages;
create policy "web: mark case messages read" on public.case_messages
  for update to authenticated
  using (public.can_use_thread(report_id, referral_id))
  with check (public.can_use_thread(report_id, referral_id));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'case_messages'
  ) then
    alter publication supabase_realtime add table public.case_messages;
  end if;
end $$;

notify pgrst, 'reload schema';
