-- Step 2 of 2: paste into Supabase → SQL Editor and Run (after step 1, 20261202000001_website_enums.sql).
-- Generated from migrations 20261202000002 … 20261204000001. Do not edit; edit the migrations instead.

-- ===== migrations/20261202000002_website_schema.sql =====
-- SafeHer website — step 2 of 4: tables.
-- Shares reports / services / referrals / legal_questions with the mobile app.
-- Existing tables are only EXTENDED (new nullable or defaulted columns); mobile columns,
-- data and the SOS tables (users, trusted_contacts, alerts, alert_locations, recordings)
-- are not touched.

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text,
  region text not null default 'Addis Ababa',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'survivor',
  org_id uuid references public.organizations (id) on delete set null,
  service_type public.service_category,
  language public.language_code not null default 'en',
  safe_contact text not null default 'in_app_only' check (safe_contact in ('in_app_only', 'email_ok')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Extend shared mobile tables
-- ---------------------------------------------------------------------------
alter table public.services
  add column if not exists org_id uuid references public.organizations (id) on delete set null,
  add column if not exists description text,
  add column if not exists open_24h boolean not null default false,
  add column if not exists languages public.language_code[] not null default '{am}',
  add column if not exists last_verified_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

alter table public.reports
  add column if not exists survivor_id uuid references public.profiles (id) on delete cascade,
  add column if not exists link_code_hash text,
  add column if not exists source public.case_source not null default 'self',
  add column if not exists abuse_types public.abuse_type[] not null default '{}',
  add column if not exists occurred_unknown boolean not null default false,
  add column if not exists injured text check (injured in ('yes', 'no', 'unsure')),
  add column if not exists in_danger boolean not null default false,
  add column if not exists is_minor boolean not null default false,
  add column if not exists priority public.priority not null default 'normal',
  add column if not exists health_deadline timestamptz,
  add column if not exists case_manager_id uuid references public.profiles (id) on delete set null,
  add column if not exists created_by uuid references public.profiles (id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists reports_survivor_idx on public.reports (survivor_id);
create index if not exists reports_priority_idx on public.reports (priority, created_at desc);

-- Reports created from an SOS alert came through the SOS door.
update public.reports set source = 'sos' where source_alert_id is not null and source = 'self';

-- Website referrals can be "suggested" before a service is chosen.
alter table public.referrals alter column service_id drop not null;
alter table public.referrals
  add column if not exists need public.need,
  add column if not exists priority public.priority not null default 'normal',
  add column if not exists due_at timestamptz,
  add column if not exists escalated boolean not null default false,
  add column if not exists added_by text not null default 'survivor'
    check (added_by in ('survivor', 'triage', 'staff')),
  add column if not exists forwarded_from uuid references public.referrals (id) on delete set null,
  add column if not exists created_by uuid references public.profiles (id) on delete set null,
  add column if not exists created_at timestamptz not null default now();
create index if not exists referrals_report_idx on public.referrals (report_id);
create index if not exists referrals_service_idx on public.referrals (service_id, status);

-- Deleting a case (or a survivor's account) must also delete its referrals.
do $$
declare
  con text;
begin
  select c.conname into con
  from pg_constraint c
  where c.conrelid = 'public.referrals'::regclass and c.contype = 'f'
    and c.confrelid = 'public.reports'::regclass;
  if con is not null then
    execute format('alter table public.referrals drop constraint %I', con);
  end if;
  alter table public.referrals
    add constraint referrals_report_id_fkey
    foreign key (report_id) references public.reports (id) on delete cascade;
end $$;

alter table public.legal_questions
  add column if not exists asked_by uuid references public.profiles (id) on delete cascade,
  add column if not exists answered_by_profile uuid references public.profiles (id) on delete set null,
  add column if not exists answered_at timestamptz;

-- ---------------------------------------------------------------------------
-- Website-only case tables
-- ---------------------------------------------------------------------------
-- Which parts of her report each need's service may see.
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  need public.need not null,
  fields text[] not null default '{}'
    check (fields <@ array['what_happened', 'when', 'injuries', 'description', 'name', 'location']::text[]),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists consents_report_idx on public.consents (report_id, need) where revoked_at is null;

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  need public.need not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.case_notes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  org_id uuid references public.organizations (id) on delete cascade,
  staff_id uuid references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Timeline. Never put story text in `data`.
create table if not exists public.case_events (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_kind text not null check (actor_kind in ('survivor', 'staff', 'system')),
  type text not null,
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create index if not exists case_events_report_idx on public.case_events (report_id, at);

create table if not exists public.access_log (
  id bigint generated always as identity primary key,
  staff_id uuid references public.profiles (id) on delete set null,
  report_id uuid not null references public.reports (id) on delete cascade,
  action text not null,
  at timestamptz not null default now()
);
create index if not exists access_log_report_idx on public.access_log (report_id, at);

-- In-site notifications. No story text, names or abuse type: the UI builds the text from `type`.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  report_id uuid references public.reports (id) on delete cascade,
  case_code text,
  urgent boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_idx on public.notifications (recipient_id, created_at desc)
  where read_at is null;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists reports_touch on public.reports;
create trigger reports_touch before update on public.reports
  for each row execute function public.touch_updated_at();

-- Case code like SS-4821-KQ when the caller did not give one (mobile sets its own).
create or replace function public.generate_case_code()
returns text language plpgsql set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text;
begin
  loop
    code := 'SS-' || lpad((floor(random() * 10000))::int::text, 4, '0') || '-'
      || substr(letters, 1 + floor(random() * 24)::int, 1)
      || substr(letters, 1 + floor(random() * 24)::int, 1);
    exit when not exists (select 1 from public.reports r where r.case_code = code);
  end loop;
  return code;
end $$;

-- Triage (SPEC M2) runs in the database, so every door — website, portal, mobile — gets it.
create or replace function public.reports_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  is_sexual boolean;
  recent boolean;
begin
  if tg_op = 'INSERT' and (new.case_code is null or new.case_code = '') then
    new.case_code := public.generate_case_code();
  end if;

  is_sexual := 'sexual' = any (new.abuse_types) or new.abuse_type = 'sexual';
  recent := new.occurred_unknown or new.occurred_at is null
            or new.occurred_at > now() - interval '72 hours';

  if tg_op = 'INSERT'
     or new.abuse_types is distinct from old.abuse_types
     or new.abuse_type is distinct from old.abuse_type
     or new.occurred_at is distinct from old.occurred_at
     or new.occurred_unknown is distinct from old.occurred_unknown
     or new.injured is distinct from old.injured
     or new.in_danger is distinct from old.in_danger then
    new.priority := case
      when new.in_danger then 'critical'::public.priority
      when is_sexual and recent then 'critical'::public.priority
      when new.injured = 'yes' then 'high'::public.priority
      else 'normal'::public.priority
    end;
    new.health_deadline := case
      when is_sexual and new.occurred_at is not null and new.occurred_at > now() - interval '72 hours'
        then new.occurred_at + interval '72 hours'
    end;
  end if;
  return new;
end $$;

drop trigger if exists reports_before_write on public.reports;
create trigger reports_before_write before insert or update on public.reports
  for each row execute function public.reports_before_write();

-- New auth user → survivor profile with the name given at sign-up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'language' in ('en', 'am', 'om', 'ti')
      then (new.raw_user_meta_data ->> 'language')::public.language_code else 'en' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only a sysadmin (or the service role) may change role / org / service_type.
create or replace function public.profiles_guard_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.role, new.org_id, new.service_type) is distinct from (old.role, old.org_id, old.service_type)
     and auth.uid() is not null
     and coalesce((select p.role from public.profiles p where p.id = auth.uid()), 'survivor') <> 'sysadmin' then
    raise exception 'Only a sysadmin can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.profiles_guard_role();

-- Lets the team (service role only) check which RLS policies exist.
create or replace function public.inspect_policies()
returns table (tablename name, policyname name, cmd text, roles name[], qual text, with_check text)
language sql security definer set search_path = '' as $$
  select p.tablename, p.policyname, p.cmd, p.roles, p.qual, p.with_check
  from pg_catalog.pg_policies p where p.schemaname = 'public' order by 1, 2
$$;
revoke execute on function public.inspect_policies() from public, anon, authenticated;
grant execute on function public.inspect_policies() to service_role;


-- ===== migrations/20261202000003_website_rls.sql =====
-- SafeHer website — step 3 of 4: role-based access (SPEC M6).
-- Adds website policies next to any existing mobile policies (Postgres ORs them).
-- Clients never insert or delete website rows directly; server route handlers use the
-- service role for writes.

-- ---------------------------------------------------------------------------
-- Helpers (security definer, so they can read profiles/reports without RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.my_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.my_org()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.org_id from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.my_service_type()
returns public.service_category language sql stable security definer set search_path = '' as $$
  select p.service_type from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() <> 'survivor', false)
$$;

create or replace function public.is_my_report(r_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.reports r where r.id = r_id and r.survivor_id = auth.uid())
$$;

-- Staff who see the whole case: case managers (only cases where she asked for help),
-- the frontline worker who created it, and sysadmin.
create or replace function public.can_staff_see_report(r_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reports r
    where r.id = r_id
      and (
        public.my_role() = 'sysadmin'
        or (public.my_role() = 'case_manager' and r.consent = 'want_help'
            and (r.case_manager_id is null or r.case_manager_id = auth.uid()))
        or (public.my_role() = 'frontline' and r.created_by = auth.uid())
      )
  )
$$;

-- Needs through which a provider (or org admin) is involved: a referral to their
-- organisation, or an access request she approved.
create or replace function public.provider_needs_for_report(r_id uuid)
returns public.need[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.need) filter (where x.need is not null), '{}')
  from (
    select rf.need
    from public.referrals rf
    join public.services s on s.id = rf.service_id
    where rf.report_id = r_id
      and rf.status <> 'suggested'
      and public.my_role() in ('provider', 'org_admin')
      and s.org_id = public.my_org()
    union
    select ar.need
    from public.access_requests ar
    where ar.report_id = r_id and ar.staff_id = auth.uid() and ar.status = 'approved'
  ) x
$$;

-- ---------------------------------------------------------------------------
-- Consent-filtered case view for staff. Every call is written to access_log.
-- ---------------------------------------------------------------------------
create or replace function public.get_case_for_staff(p_case_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
  full_access boolean;
  v_needs public.need[];
  v_fields text[];
  result jsonb;
begin
  if not public.is_staff() then
    return null;
  end if;

  select * into r from public.reports where case_code = p_case_code;
  if not found then
    return null;
  end if;

  full_access := public.can_staff_see_report(r.id);
  if full_access then
    v_fields := array['what_happened', 'when', 'injuries', 'description', 'name', 'location'];
  else
    v_needs := public.provider_needs_for_report(r.id);
    if cardinality(v_needs) = 0 then
      return null;
    end if;
    select coalesce(array_agg(distinct f), '{}') into v_fields
    from public.consents c, unnest(c.fields) f
    where c.report_id = r.id and c.need = any (v_needs) and c.revoked_at is null;
  end if;

  -- Always visible to involved staff: reference, urgency and safety flags.
  result := jsonb_build_object(
    'id', r.id,
    'case_code', r.case_code,
    'priority', r.priority,
    'health_deadline', r.health_deadline,
    'in_danger', r.in_danger,
    'is_minor', r.is_minor,
    'status', r.status,
    'source', r.source,
    'created_at', r.created_at,
    'full_access', full_access,
    'visible_needs', to_jsonb(v_needs),
    'fields', to_jsonb(v_fields)
  );
  if 'what_happened' = any (v_fields) then
    result := result || jsonb_build_object('abuse_types', r.abuse_types, 'abuse_type', r.abuse_type);
  end if;
  if 'when' = any (v_fields) then
    result := result || jsonb_build_object('occurred_at', r.occurred_at, 'occurred_unknown', r.occurred_unknown);
  end if;
  if 'injuries' = any (v_fields) then
    result := result || jsonb_build_object('injured', r.injured);
  end if;
  if 'description' = any (v_fields) then
    result := result || jsonb_build_object('description', r.description);
  end if;
  if 'location' = any (v_fields) then
    result := result || jsonb_build_object('location_label', r.location_label);
  end if;
  if 'name' = any (v_fields) then
    result := result || jsonb_build_object(
      'full_name', (select p.full_name from public.profiles p where p.id = r.survivor_id));
  end if;

  insert into public.access_log (staff_id, report_id, action) values (auth.uid(), r.id, 'view');
  return result;
end $$;

revoke execute on function public.get_case_for_staff(text) from public, anon;
grant execute on function public.get_case_for_staff(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS (no-op where the mobile team already did)
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.reports enable row level security;
alter table public.referrals enable row level security;
alter table public.consents enable row level security;
alter table public.access_requests enable row level security;
alter table public.case_notes enable row level security;
alter table public.case_events enable row level security;
alter table public.access_log enable row level security;
alter table public.legal_questions enable row level security;
alter table public.notifications enable row level security;

-- Public directory (the mobile setup had revoked table access from anon)
grant select on public.services, public.organizations to anon, authenticated;
grant select on public.profiles, public.reports, public.referrals, public.consents,
  public.access_requests, public.case_notes, public.case_events, public.access_log,
  public.legal_questions, public.notifications to authenticated;
drop policy if exists "web: organizations are public" on public.organizations;
create policy "web: organizations are public" on public.organizations
  for select to anon, authenticated using (true);
drop policy if exists "web: active services are public" on public.services;
create policy "web: active services are public" on public.services
  for select to anon, authenticated using (active);

-- Profiles
drop policy if exists "web: read profiles" on public.profiles;
create policy "web: read profiles" on public.profiles
  for select to authenticated using (
    id = auth.uid()
    or public.my_role() = 'sysadmin'
    or (public.my_role() = 'org_admin' and org_id = public.my_org())
  );
drop policy if exists "web: update own profile" on public.profiles;
create policy "web: update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Reports: she sees her own; case staff see whole cases. Providers use get_case_for_staff().
drop policy if exists "web: read reports" on public.reports;
create policy "web: read reports" on public.reports
  for select to authenticated using (survivor_id = auth.uid() or public.can_staff_see_report(id));

-- Referrals
drop policy if exists "web: read referrals" on public.referrals;
create policy "web: read referrals" on public.referrals
  for select to authenticated using (
    public.is_my_report(report_id)
    or public.can_staff_see_report(report_id)
    or (
      status <> 'suggested'
      and public.my_role() in ('provider', 'org_admin')
      and exists (select 1 from public.services s where s.id = service_id and s.org_id = public.my_org())
    )
  );

drop policy if exists "web: read consents" on public.consents;
create policy "web: read consents" on public.consents
  for select to authenticated using (public.is_my_report(report_id) or public.can_staff_see_report(report_id));

drop policy if exists "web: read access requests" on public.access_requests;
create policy "web: read access requests" on public.access_requests
  for select to authenticated using (public.is_my_report(report_id) or staff_id = auth.uid());

drop policy if exists "web: read own org notes" on public.case_notes;
create policy "web: read own org notes" on public.case_notes
  for select to authenticated using (
    public.my_role() = 'sysadmin' or (public.is_staff() and org_id = public.my_org())
  );

drop policy if exists "web: read case events" on public.case_events;
create policy "web: read case events" on public.case_events
  for select to authenticated using (
    public.is_my_report(report_id)
    or public.can_staff_see_report(report_id)
    or cardinality(public.provider_needs_for_report(report_id)) > 0
  );

drop policy if exists "web: read access log" on public.access_log;
create policy "web: read access log" on public.access_log
  for select to authenticated using (public.is_my_report(report_id) or public.my_role() = 'sysadmin');

drop policy if exists "web: read legal questions" on public.legal_questions;
create policy "web: read legal questions" on public.legal_questions
  for select to authenticated using (
    asked_by = auth.uid()
    or (public.my_role() = 'provider' and public.my_service_type() = 'legal')
    or public.my_role() = 'sysadmin'
  );

drop policy if exists "web: read own notifications" on public.notifications;
create policy "web: read own notifications" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());
drop policy if exists "web: mark own notifications read" on public.notifications;
create policy "web: mark own notifications read" on public.notifications
  for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- Clients may only change these columns.
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke update on public.profiles from anon, authenticated;
grant update (full_name, language, safe_contact) on public.profiles to authenticated;


-- ===== migrations/20261202000004_website_notifications.sql =====
-- SafeHer website — step 4 of 4: realtime notifications (W1.5).
-- Triggers create notifications for every change, whichever door it came through
-- (website, portal or mobile). Clients receive them through Supabase Realtime.

create or replace function public.notify(
  p_recipient uuid,
  p_type public.notification_type,
  p_report uuid,
  p_case_code text,
  p_urgent boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Don't notify the person who made the change.
  if p_recipient is null or p_recipient = auth.uid() then
    return;
  end if;
  insert into public.notifications (recipient_id, type, report_id, case_code, urgent)
  values (p_recipient, p_type, p_report, p_case_code, coalesce(p_urgent, false));
end $$;

-- Notify everyone working at the organisation that runs a service.
create or replace function public.notify_service_org(
  p_service uuid,
  p_type public.notification_type,
  p_report uuid,
  p_case_code text,
  p_urgent boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  staff record;
begin
  for staff in
    select p.id
    from public.profiles p
    join public.services s on s.org_id = p.org_id
    where s.id = p_service and p.role in ('provider', 'org_admin', 'case_manager')
  loop
    perform public.notify(staff.id, p_type, p_report, p_case_code, p_urgent);
  end loop;
end $$;

-- New case → all case managers (urgent when critical). Only when she asked for help.
create or replace function public.on_report_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cm record;
begin
  if new.consent <> 'want_help' then
    return new;
  end if;
  if new.case_manager_id is not null then
    perform public.notify(new.case_manager_id, 'case_created', new.id, new.case_code, new.priority = 'critical');
  else
    for cm in select p.id from public.profiles p where p.role = 'case_manager' loop
      perform public.notify(cm.id, 'case_created', new.id, new.case_code, new.priority = 'critical');
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists reports_notify_created on public.reports;
create trigger reports_notify_created after insert on public.reports
  for each row execute function public.on_report_created();

-- Referral created
create or replace function public.on_referral_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
begin
  select * into r from public.reports where id = new.report_id;

  if new.status = 'suggested' then
    perform public.notify(r.survivor_id, 'need_suggested', r.id, r.case_code, false);
    perform public.notify(r.case_manager_id, 'need_suggested', r.id, r.case_code, false);
  elsif new.service_id is not null then
    perform public.notify_service_org(new.service_id, 'referral_received', r.id, r.case_code, new.priority = 'critical');
    perform public.notify(r.case_manager_id, 'referral_received', r.id, r.case_code, false);
  end if;
  return new;
end $$;

drop trigger if exists referrals_notify_created on public.referrals;
create trigger referrals_notify_created after insert on public.referrals
  for each row execute function public.on_referral_created();

-- Referral changed: status, forwarding or escalation
create or replace function public.on_referral_updated()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
begin
  select * into r from public.reports where id = new.report_id;

  -- Escalated or moved to another service → the new organisation must act now.
  if (new.escalated and not old.escalated)
     or (new.service_id is distinct from old.service_id and new.service_id is not null and old.status <> 'suggested') then
    perform public.notify_service_org(new.service_id, 'referral_escalated', r.id, r.case_code, true);
    perform public.notify(r.case_manager_id, 'referral_escalated', r.id, r.case_code, true);
    return new;
  end if;

  if new.status is distinct from old.status then
    if old.status = 'suggested' and new.service_id is not null then
      perform public.notify_service_org(new.service_id, 'referral_received', r.id, r.case_code, new.priority = 'critical');
    end if;
    perform public.notify(r.survivor_id, 'referral_updated', r.id, r.case_code, false);
    perform public.notify(r.case_manager_id, 'referral_updated', r.id, r.case_code, false);
  end if;
  return new;
end $$;

drop trigger if exists referrals_notify_updated on public.referrals;
create trigger referrals_notify_updated after update on public.referrals
  for each row execute function public.on_referral_updated();

-- Access requests
create or replace function public.on_access_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.reports;
begin
  select * into r from public.reports where id = new.report_id;
  if tg_op = 'INSERT' then
    perform public.notify(r.survivor_id, 'access_requested', r.id, r.case_code, false);
  elsif new.status is distinct from old.status and new.status in ('approved', 'denied') then
    perform public.notify(new.staff_id, 'access_decided', r.id, r.case_code, false);
  end if;
  return new;
end $$;

drop trigger if exists access_requests_notify on public.access_requests;
create trigger access_requests_notify after insert or update on public.access_requests
  for each row execute function public.on_access_request();

-- These helpers are for triggers only.
revoke execute on function public.notify(uuid, public.notification_type, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.notify_service_org(uuid, public.notification_type, uuid, text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: clients subscribe to these; RLS decides which rows each user receives.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['notifications', 'referrals', 'case_events'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ===== migrations/20261202000005_website_voice_notes.sql =====
-- SafeHer website — step 5: voice notes (W3.5).
-- When she tells her story by voice, the audio, the transcript in the language she spoke
-- and an English translation are saved with her case. Separate from the mobile SOS
-- `recordings` table, which is not touched.

-- Private bucket. No storage policies are added: only the server (service role) reads or
-- writes it, and staff get short-lived signed links after a consent check.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-notes', 'voice-notes', false, 10485760,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.voice_notes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  survivor_id uuid references public.profiles (id) on delete cascade,
  storage_path text not null unique,          -- voice-notes/<report_id>/<id>.<ext>
  mime_type text not null,
  duration_seconds integer check (duration_seconds between 0 and 600),
  language public.language_code not null,     -- language she spoke
  transcript text not null,                   -- in that language, as she confirmed it
  transcript_en text,                         -- English translation (null if translation failed)
  translation_engine text not null default 'none'
    check (translation_engine in ('none', 'addis_ai', 'groq')), -- machine translation: label it in the portal
  source text not null default 'referral' check (source in ('referral', 'assist', 'rights')),
  created_at timestamptz not null default now()
);
create index if not exists voice_notes_report_idx on public.voice_notes (report_id, created_at);

alter table public.voice_notes enable row level security;
grant select on public.voice_notes to authenticated;

-- She sees her own; case managers / frontline / sysadmin who see the whole case see them;
-- a provider only when she let that service see "your own words" (description).
drop policy if exists "web: read voice notes" on public.voice_notes;
create policy "web: read voice notes" on public.voice_notes
  for select to authenticated using (
    public.is_my_report(report_id)
    or public.can_staff_see_report(report_id)
    or exists (
      select 1 from public.consents c
      where c.report_id = voice_notes.report_id
        and c.revoked_at is null
        and 'description' = any (c.fields)
        and c.need = any (public.provider_needs_for_report(voice_notes.report_id))
    )
  );
-- No insert/update/delete policies: writes go through the server only.


-- ===== migrations/20261202000006_website_escalation.sql =====
-- SafeHer website — step 6: escalation (W7).
-- A critical referral that no one accepted within 30 minutes moves to the nearest other
-- service that meets the same need and is open 24 hours. The existing referral trigger
-- (on_referral_updated) then notifies the new organisation and the case manager.
-- Runs every 5 minutes with pg_cron when the extension is available.

create or replace function public.need_service_types(p_need public.need)
returns public.service_category[] language sql immutable set search_path = '' as $$
  select case p_need
    when 'health' then array['one_stop', 'health']::public.service_category[]
    when 'psychosocial' then array['psychosocial', 'one_stop']::public.service_category[]
    when 'legal' then array['legal']::public.service_category[]
    when 'police' then array['police', 'protection']::public.service_category[]
    when 'protection' then array['protection', 'police']::public.service_category[]
    when 'shelter' then array['shelter']::public.service_category[]
    when 'livelihood' then array['livelihood', 'association']::public.service_category[]
  end
$$;

create or replace function public.escalate_critical_referrals()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  ref record;
  cur public.services;
  next_id uuid;
  moved integer := 0;
begin
  for ref in
    select rf.*
    from public.referrals rf
    where rf.priority = 'critical'
      and rf.status = 'sent'
      and not rf.escalated
      and rf.need is not null
      and rf.created_at < now() - interval '30 minutes'
    for update skip locked
  loop
    select * into cur from public.services where id = ref.service_id;

    -- Nearest other open-24h service for the same need, not already in this case's plan.
    select s.id into next_id
    from public.services s
    where s.active
      and s.open_24h
      and s.category = any (public.need_service_types(ref.need))
      and s.id is distinct from ref.service_id
      and not exists (
        select 1 from public.referrals o
        where o.report_id = ref.report_id and o.service_id = s.id and o.need = ref.need
      )
    order by
      case when cur.lat is null or s.lat is null then 1 else 0 end,
      power(coalesce(s.lat, 0) - coalesce(cur.lat, 0), 2) + power(coalesce(s.lng, 0) - coalesce(cur.lng, 0), 2)
    limit 1;

    update public.referrals
    set escalated = true,
        service_id = coalesce(next_id, service_id),
        due_at = now() + interval '2 hours'
    where id = ref.id;

    insert into public.case_events (report_id, actor_kind, type, data)
    values (ref.report_id, 'system', 'referral_escalated', jsonb_build_object('need', ref.need, 'moved', next_id is not null));

    moved := moved + 1;
  end loop;
  return moved;
end $$;

revoke execute on function public.escalate_critical_referrals() from public, anon, authenticated;
grant execute on function public.escalate_critical_referrals() to service_role;

-- Schedule it (Supabase: Database → Extensions → pg_cron). Skipped quietly if unavailable.
do $$
begin
  create extension if not exists pg_cron;
  if exists (select 1 from cron.job where jobname = 'safeher-escalate') then
    perform cron.unschedule('safeher-escalate');
  end if;
  perform cron.schedule('safeher-escalate', '*/5 * * * *', 'select public.escalate_critical_referrals()');
exception when others then
  raise notice 'pg_cron not available (%). Run select public.escalate_critical_referrals() on a schedule instead.', sqlerrm;
end $$;


-- ===== migrations/20261202000007_website_legal_questions.sql =====
-- SafeHer website — step 7: Know your rights / Ask a lawyer (W6.5).
-- legal_questions already exists (mobile) and got asked_by / answered_by_profile / answered_at
-- in step 2. This adds: unique codes, notifications both ways, and Realtime.
-- Notifications carry only the question code (in case_code) — never the question text.

alter type public.notification_type add value if not exists 'legal_question_asked';
alter type public.notification_type add value if not exists 'legal_question_answered';

create unique index if not exists legal_questions_code_key on public.legal_questions (code);
create index if not exists legal_questions_asked_by_idx on public.legal_questions (asked_by, created_at desc);
create index if not exists legal_questions_status_idx on public.legal_questions (status, created_at);

-- New question → every lawyer (provider with service_type legal). Answer → the woman who asked.
create or replace function public.on_legal_question_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lawyer record;
begin
  if tg_op = 'INSERT' and new.status = 'open' then
    for lawyer in
      select p.id from public.profiles p where p.role = 'provider' and p.service_type = 'legal'
    loop
      perform public.notify(lawyer.id, 'legal_question_asked'::public.notification_type, null, new.code, false);
    end loop;
  elsif tg_op = 'UPDATE' and new.status in ('answered', 'referred') and old.status = 'open' then
    perform public.notify(new.asked_by, 'legal_question_answered'::public.notification_type, null, new.code, false);
  end if;
  return new;
end $$;

drop trigger if exists legal_question_changed on public.legal_questions;
create trigger legal_question_changed
  after insert or update of status on public.legal_questions
  for each row execute function public.on_legal_question_changed();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'legal_questions'
  ) then
    alter publication supabase_realtime add table public.legal_questions;
  end if;
end $$;


-- ===== migrations/20261204000001_retention.sql =====
-- Retention limits (Safe by Design: "Set a retention limit"). Data that is only needed for a
-- short time is deleted automatically. Her cases stay until she deletes them or her account.
--
--   SOS location points        90 days after the alert ended
--   In-site notifications      30 days after being read, 180 days at most
--   Staff access log           1 year (she can see who opened her case during that time)
--   Anonymous lawyer questions 1 year
--
-- SOS audio chunks that never became part of a case are removed (files + rows) by
-- GET /api/cron/retention, because storage files can't be deleted from SQL.

create or replace function public.apply_retention()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_locations int;
  n_notifications int;
  n_access int;
  n_questions int;
begin
  delete from public.alert_locations l
  using public.alerts a
  where l.alert_id = a.id and a.ended_at is not null and a.ended_at < now() - interval '90 days';
  get diagnostics n_locations = row_count;

  delete from public.notifications
  where (read_at is not null and read_at < now() - interval '30 days')
     or created_at < now() - interval '180 days';
  get diagnostics n_notifications = row_count;

  delete from public.access_log where at < now() - interval '365 days';
  get diagnostics n_access = row_count;

  delete from public.legal_questions where created_at < now() - interval '365 days';
  get diagnostics n_questions = row_count;

  -- Counts only: no ids, no content.
  return jsonb_build_object(
    'alert_locations', n_locations,
    'notifications', n_notifications,
    'access_log', n_access,
    'legal_questions', n_questions
  );
end $$;

revoke execute on function public.apply_retention() from public, anon, authenticated;
grant execute on function public.apply_retention() to service_role;

-- Daily at 02:30. Skipped quietly if pg_cron is unavailable (the cron route also calls it).
do $$
begin
  create extension if not exists pg_cron;
  if exists (select 1 from cron.job where jobname = 'safeher-retention') then
    perform cron.unschedule('safeher-retention');
  end if;
  perform cron.schedule('safeher-retention', '30 2 * * *', 'select public.apply_retention()');
exception when others then
  raise notice 'pg_cron not available (%). Call GET /api/cron/retention daily instead.', sqlerrm;
end $$;

