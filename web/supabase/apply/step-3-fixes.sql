-- Step 3: paste into Supabase → SQL Editor and Run (after steps 1 and 2).
-- Generated from migrations after 20261204000001. Do not edit; edit the migrations instead.

-- ===== migrations/20261205000001_fix_case_code_check.sql =====
-- Allow both mobile (SS-1234) and website (SS-4821-KQ) case codes on reports.
alter table public.reports drop constraint if exists reports_case_code_check;
alter table public.reports
  add constraint reports_case_code_check
  check (case_code ~ '^SS-[0-9]{4,6}(-[A-Z]{2})?$');

-- Make PostgREST see the new tables at once.
notify pgrst, 'reload schema';
