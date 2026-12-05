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
