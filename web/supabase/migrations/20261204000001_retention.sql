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
