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
