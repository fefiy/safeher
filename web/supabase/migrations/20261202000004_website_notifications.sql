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
