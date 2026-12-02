-- SafeHer website — step 1 of 4: enum values and new enum types.
-- Run this file ON ITS OWN first: new enum values cannot be used in the same transaction.
-- Only ADDS to the mobile team's existing types; nothing is removed or renamed.

-- Existing mobile type public.service_category ('health','legal','psychosocial','protection')
alter type public.service_category add value if not exists 'one_stop';
alter type public.service_category add value if not exists 'police';
alter type public.service_category add value if not exists 'shelter';
alter type public.service_category add value if not exists 'association';
alter type public.service_category add value if not exists 'livelihood';

-- Existing mobile type public.case_status ('received','contacted','supported','closed')
-- gains the website referral statuses.
alter type public.case_status add value if not exists 'suggested';
alter type public.case_status add value if not exists 'sent';
alter type public.case_status add value if not exists 'accepted';
alter type public.case_status add value if not exists 'completed';
alter type public.case_status add value if not exists 'declined';
alter type public.case_status add value if not exists 'paused';
alter type public.case_status add value if not exists 'not_reached';

-- New website types
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role' and typnamespace = 'public'::regnamespace) then
    create type public.user_role as enum
      ('survivor', 'frontline', 'case_manager', 'provider', 'org_admin', 'coordinator', 'sysadmin');
  end if;
  if not exists (select 1 from pg_type where typname = 'need' and typnamespace = 'public'::regnamespace) then
    create type public.need as enum
      ('health', 'psychosocial', 'legal', 'police', 'protection', 'shelter', 'livelihood');
  end if;
  if not exists (select 1 from pg_type where typname = 'priority' and typnamespace = 'public'::regnamespace) then
    create type public.priority as enum ('critical', 'high', 'normal');
  end if;
  if not exists (select 1 from pg_type where typname = 'case_source' and typnamespace = 'public'::regnamespace) then
    create type public.case_source as enum ('self', 'guide', 'sos', 'staff', 'ussd');
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_type' and typnamespace = 'public'::regnamespace) then
    create type public.notification_type as enum
      ('case_created', 'referral_received', 'referral_updated', 'need_suggested',
       'access_requested', 'access_decided', 'referral_escalated');
  end if;
end $$;
