-- Step 5: paste into Supabase → SQL Editor and Run (after step 4).
-- Generated from migrations/20261206000002_org_portal.sql. Do not edit; edit the migration instead.

-- Team C (organisation staff): the short reason an organisation gives with an onward
-- referral, for the case admin. Run after 20261206000001_redesign.sql.
alter table public.referrals
  add column if not exists note text check (note is null or length(note) <= 500);

notify pgrst, 'reload schema';
