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
