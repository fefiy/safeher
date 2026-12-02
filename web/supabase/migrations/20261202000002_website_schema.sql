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
