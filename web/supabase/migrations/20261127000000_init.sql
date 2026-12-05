-- SafeHer (Silent Shield) — initial schema (Track C1). See docs/SPEC.md §5.
--
-- Rules:
--  * Row Level Security is ON for every table and there are NO public policies.
--    Only the Next.js server (service-role key) reads and writes.
--  * The only extra policies let a signed-in staff member (Supabase Auth) read the
--    reports and referrals of their own service.
--  * Locations are geography(Point, 4326), generated from lat/lng columns so the API
--    can read and write plain numbers.

create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums

create type language_code as enum ('en', 'am', 'om', 'ti');
create type alert_trigger as enum ('button', 'power', 'codeword');
create type alert_status as enum ('active', 'safe', 'closed');
create type abuse_type as enum ('physical', 'sexual', 'emotional', 'economic', 'online');
create type consent_choice as enum ('record_only', 'want_help');
create type urgency_level as enum ('high', 'medium', 'low');
create type case_status as enum ('received', 'contacted', 'supported', 'closed');
create type service_category as enum ('health', 'legal', 'psychosocial', 'protection');
create type staff_role as enum ('caseworker', 'lawyer');
create type legal_question_status as enum ('open', 'answered', 'referred');

-- ---------------------------------------------------------------- users

create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text,
  language language_code not null default 'en',
  pin_hash text not null,
  created_at timestamptz not null default now()
);

create table trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  name text not null,
  phone text not null,
  "order" smallint not null check ("order" between 1 and 3),
  confirmed boolean not null default false,
  confirm_token text not null unique default encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now(),
  unique (user_id, "order")
);

-- ---------------------------------------------------------------- SOS alerts

create table alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  trigger alert_trigger not null,
  status alert_status not null default 'active',
  tracking_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index alerts_active_idx on alerts (status) where status = 'active';

create table alert_locations (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references alerts (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location geography(Point, 4326)
    generated always as (st_setsrid(st_makepoint(lng, lat), 4326)::geography) stored,
  recorded_at timestamptz not null default now()
);
create index alert_locations_alert_idx on alert_locations (alert_id, recorded_at);

-- ---------------------------------------------------------------- services

create table services (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  category service_category not null,
  address text not null default '',
  phone text not null default '',
  hours text not null default '',
  lat double precision not null,
  lng double precision not null,
  location geography(Point, 4326)
    generated always as (st_setsrid(st_makepoint(lng, lat), 4326)::geography) stored,
  active boolean not null default true
);
create index services_location_idx on services using gist (location);

-- ---------------------------------------------------------------- reports

create table reports (
  id uuid primary key default gen_random_uuid(),
  case_code text not null unique check (case_code ~ '^SS-[0-9]{4,6}$'),
  user_id uuid references users (id) on delete set null,
  -- null only for drafts created automatically from an SOS recording
  abuse_type abuse_type,
  description text not null default '',
  occurred_at timestamptz,
  lat double precision,
  lng double precision,
  location geography(Point, 4326)
    generated always as (
      case when lat is null or lng is null then null
           else st_setsrid(st_makepoint(lng, lat), 4326)::geography end
    ) stored,
  location_label text,
  consent consent_choice not null default 'record_only',
  urgency urgency_level not null default 'medium',
  status case_status not null default 'received',
  evidence_paths text[] not null default '{}',
  source_alert_id uuid references alerts (id) on delete set null,
  created_at timestamptz not null default now()
);

create table recordings (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid references alerts (id) on delete cascade,
  report_id uuid references reports (id) on delete set null,
  file_path text not null,
  chunk_no integer not null default 0,
  transcript text,
  language language_code,
  created_at timestamptz not null default now(),
  unique (alert_id, chunk_no)
);

create table referrals (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports (id) on delete cascade,
  service_id uuid not null references services (id) on delete cascade,
  status case_status not null default 'received',
  note text,
  updated_at timestamptz not null default now(),
  unique (report_id, service_id)
);

-- ---------------------------------------------------------------- staff & legal

-- staff.id is the Supabase Auth user id (auth.users.id).
create table staff (
  id uuid primary key references auth.users (id) on delete cascade,
  service_id uuid references services (id) on delete set null,
  email text not null unique,
  role staff_role not null default 'caseworker'
);

-- No user_id on purpose: questions are anonymous (SPEC M7).
create table legal_questions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^Q-[0-9]{4,6}$'),
  language language_code not null default 'en',
  question text not null,
  ai_answer text,
  status legal_question_status not null default 'open',
  lawyer_answer text,
  answered_by uuid references staff (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS

alter table users enable row level security;
alter table trusted_contacts enable row level security;
alter table alerts enable row level security;
alter table alert_locations enable row level security;
alter table services enable row level security;
alter table reports enable row level security;
alter table recordings enable row level security;
alter table referrals enable row level security;
alter table staff enable row level security;
alter table legal_questions enable row level security;

-- The staff member's own service (null for non-staff).
create or replace function current_staff_service_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select service_id from staff where id = auth.uid()
$$;

create or replace function current_staff_role()
returns staff_role
language sql
stable
security definer
set search_path = public
as $$
  select role from staff where id = auth.uid()
$$;

create policy staff_read_self on staff
  for select to authenticated
  using (id = auth.uid());

create policy staff_read_own_referrals on referrals
  for select to authenticated
  using (service_id = current_staff_service_id());

create policy staff_read_referred_reports on reports
  for select to authenticated
  using (
    exists (
      select 1 from referrals r
      where r.report_id = reports.id
        and r.service_id = current_staff_service_id()
    )
  );

create policy staff_read_own_service on services
  for select to authenticated
  using (id = current_staff_service_id());

-- Live alerts map (SPEC M6): caseworkers see alerts and their location trail.
create policy caseworkers_read_alerts on alerts
  for select to authenticated
  using (current_staff_role() = 'caseworker');

create policy caseworkers_read_alert_locations on alert_locations
  for select to authenticated
  using (current_staff_role() = 'caseworker');

create policy lawyers_read_questions on legal_questions
  for select to authenticated
  using (current_staff_role() = 'lawyer');

-- ---------------------------------------------------------------- functions

-- Closest services to a point, optionally one category. Distance in metres.
create or replace function nearby_services(
  lat double precision,
  lng double precision,
  category service_category default null,
  max_results integer default 30
)
returns table (
  id uuid,
  name text,
  category service_category,
  address text,
  phone text,
  hours text,
  lat double precision,
  lng double precision,
  distance_meters double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select s.id, s.name, s.category, s.address, s.phone, s.hours, s.lat, s.lng,
         st_distance(s.location, st_setsrid(st_makepoint(nearby_services.lng, nearby_services.lat), 4326)::geography)
           as distance_meters
  from services s
  where s.active
    and (nearby_services.category is null or s.category = nearby_services.category)
  order by s.location <-> st_setsrid(st_makepoint(nearby_services.lng, nearby_services.lat), 4326)::geography
  limit greatest(1, least(max_results, 100))
$$;

revoke all on function nearby_services(double precision, double precision, service_category, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------- storage

-- Private bucket for report photos and SOS audio. Only the server (service role)
-- uploads; the dashboard gets short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit)
values ('evidence', 'evidence', false, 15728640)
on conflict (id) do update set public = false;

-- ---------------------------------------------------------------- realtime

-- The dashboard (Track D) and the tracking page listen to live alert updates.
alter publication supabase_realtime add table alerts, alert_locations;
