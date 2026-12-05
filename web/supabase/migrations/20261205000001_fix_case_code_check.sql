-- Allow both mobile (SS-1234) and website (SS-4821-KQ) case codes on reports.
alter table public.reports drop constraint if exists reports_case_code_check;
alter table public.reports
  add constraint reports_case_code_check
  check (case_code ~ '^SS-[0-9]{4,6}(-[A-Z]{2})?$');
