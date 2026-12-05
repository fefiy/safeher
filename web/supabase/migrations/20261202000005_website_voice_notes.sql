-- SafeHer website — step 5: voice notes (W3.5).
-- When she tells her story by voice, the audio, the transcript in the language she spoke
-- and an English translation are saved with her case. Separate from the mobile SOS
-- `recordings` table, which is not touched.

-- Private bucket. No storage policies are added: only the server (service role) reads or
-- writes it, and staff get short-lived signed links after a consent check.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-notes', 'voice-notes', false, 10485760,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.voice_notes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  survivor_id uuid references public.profiles (id) on delete cascade,
  storage_path text not null unique,          -- voice-notes/<report_id>/<id>.<ext>
  mime_type text not null,
  duration_seconds integer check (duration_seconds between 0 and 600),
  language public.language_code not null,     -- language she spoke
  transcript text not null,                   -- in that language, as she confirmed it
  transcript_en text,                         -- English translation (null if translation failed)
  translation_engine text not null default 'none'
    check (translation_engine in ('none', 'addis_ai', 'groq')), -- machine translation: label it in the portal
  source text not null default 'referral' check (source in ('referral', 'assist', 'rights')),
  created_at timestamptz not null default now()
);
create index if not exists voice_notes_report_idx on public.voice_notes (report_id, created_at);

alter table public.voice_notes enable row level security;
grant select on public.voice_notes to authenticated;

-- She sees her own; case managers / frontline / sysadmin who see the whole case see them;
-- a provider only when she let that service see "your own words" (description).
drop policy if exists "web: read voice notes" on public.voice_notes;
create policy "web: read voice notes" on public.voice_notes
  for select to authenticated using (
    public.is_my_report(report_id)
    or public.can_staff_see_report(report_id)
    or exists (
      select 1 from public.consents c
      where c.report_id = voice_notes.report_id
        and c.revoked_at is null
        and 'description' = any (c.fields)
        and c.need = any (public.provider_needs_for_report(voice_notes.report_id))
    )
  );
-- No insert/update/delete policies: writes go through the server only.
