-- Consolidate staff authentication and RLS onto public.profiles.
-- Drops legacy `staff`-table RLS policies from 20261127000000_init.sql that were OR'd with
-- website_rls policies and bypassed consent filtering, `status <> 'suggested'` filters, and access_log.

drop policy if exists staff_read_referred_reports on public.reports;
drop policy if exists staff_read_own_referrals on public.referrals;
drop policy if exists staff_read_own_service on public.services;
drop policy if exists staff_read_self on public.staff;
drop policy if exists caseworkers_read_alerts on public.alerts;
drop policy if exists caseworkers_read_alert_locations on public.alert_locations;
drop policy if exists lawyers_read_questions on public.legal_questions;

drop function if exists public.current_staff_service_id();
drop function if exists public.current_staff_role();

revoke all on public.staff from anon, authenticated;

-- Live alerts map: only case managers, coordinators and sysadmins (from public.profiles).
grant select on public.alerts, public.alert_locations to authenticated;

drop policy if exists "web: case managers read alerts" on public.alerts;
create policy "web: case managers read alerts" on public.alerts
  for select to authenticated
  using (public.my_role() in ('case_manager', 'coordinator', 'sysadmin'));

drop policy if exists "web: case managers read alert locations" on public.alert_locations;
create policy "web: case managers read alert locations" on public.alert_locations
  for select to authenticated
  using (public.my_role() in ('case_manager', 'coordinator', 'sysadmin'));

-- Consent-filtered referral list and detail RPCs for the live staff dashboard.
create or replace function public.list_referrals_for_staff()
returns table (
  referral_id uuid,
  report_id uuid,
  case_code text,
  abuse_type public.abuse_type,
  urgency public.urgency_level,
  status public.case_status,
  consent public.consent_choice,
  description text,
  occurred_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  location_label text,
  note text,
  from_sos boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    return;
  end if;

  return query
  with visible_referrals as (
    select
      rf.id as referral_id,
      rf.report_id,
      rf.need,
      rf.added_by,
      rf.status,
      rf.updated_at,
      rf.note,
      r.case_code,
      r.abuse_type,
      r.urgency,
      r.consent,
      r.description,
      r.occurred_at,
      r.created_at,
      r.location_label,
      r.source_alert_id,
      public.can_staff_see_report(r.id) as full_access
    from public.referrals rf
    join public.reports r on r.id = rf.report_id
    left join public.services s on s.id = rf.service_id
    where rf.status <> 'suggested'
      and (
        public.can_staff_see_report(r.id)
        or (
          public.my_role() in ('provider', 'org_admin')
          and s.org_id = public.my_org()
          and r.consent = 'want_help'
        )
      )
  ),
  with_fields as (
    select
      vr.*,
      case
        when vr.full_access then array['what_happened', 'when', 'description', 'location']::text[]
        when vr.need is not null then coalesce(
          (
            select array_agg(distinct f)
            from public.consents c, unnest(c.fields) f
            where c.report_id = vr.report_id
              and c.need = vr.need
              and c.revoked_at is null
          ),
          '{}'::text[]
        )
        when vr.added_by = 'survivor' and vr.consent = 'want_help' then
          array['what_happened', 'when', 'description', 'location']::text[]
        else '{}'::text[]
      end as v_fields
    from visible_referrals vr
  )
  select
    wf.referral_id,
    wf.report_id,
    wf.case_code,
    case when 'what_happened' = any (wf.v_fields) then wf.abuse_type else null end,
    wf.urgency,
    wf.status,
    wf.consent,
    case when 'description' = any (wf.v_fields) then coalesce(wf.description, '') else '' end,
    case when 'when' = any (wf.v_fields) then wf.occurred_at else null end,
    wf.created_at,
    wf.updated_at,
    case when 'location' = any (wf.v_fields) then wf.location_label else null end,
    wf.note,
    wf.source_alert_id is not null
  from with_fields wf
  where wf.full_access or cardinality(wf.v_fields) > 0 or wf.added_by = 'survivor'
  order by wf.updated_at desc;
end $$;

revoke execute on function public.list_referrals_for_staff() from public, anon;
grant execute on function public.list_referrals_for_staff() to authenticated;

create or replace function public.get_referral_for_staff(p_referral_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data record;
  result jsonb;
begin
  if not public.is_staff() then
    return null;
  end if;

  select * into row_data
  from public.list_referrals_for_staff() lr
  where lr.referral_id = p_referral_id;

  if not found then
    return null;
  end if;

  insert into public.access_log (staff_id, report_id, action)
  values (auth.uid(), row_data.report_id, 'view');

  result := jsonb_build_object(
    'referral_id', row_data.referral_id,
    'report_id', row_data.report_id,
    'case_code', row_data.case_code,
    'abuse_type', row_data.abuse_type,
    'urgency', row_data.urgency,
    'status', row_data.status,
    'consent', row_data.consent,
    'description', row_data.description,
    'occurred_at', row_data.occurred_at,
    'created_at', row_data.created_at,
    'updated_at', row_data.updated_at,
    'location_label', row_data.location_label,
    'note', row_data.note,
    'from_sos', row_data.from_sos
  );
  return result;
end $$;

revoke execute on function public.get_referral_for_staff(uuid) from public, anon;
grant execute on function public.get_referral_for_staff(uuid) to authenticated;
