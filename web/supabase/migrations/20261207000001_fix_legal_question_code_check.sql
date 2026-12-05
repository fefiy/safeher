-- Allow both mobile (Q-7315) and website (Q-A7B9C2) legal question codes.
alter table public.legal_questions drop constraint if exists legal_questions_code_check;
alter table public.legal_questions
  add constraint legal_questions_code_check
  check (code ~ '^Q-([0-9]{4,6}|[A-HJ-NP-Z2-9]{6,8})$');
