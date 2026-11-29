-- Neon PostgreSQL: law knowledge for the Know your rights assistant (SPEC M7).
-- Run once: psql "$DATABASE_URL" -f rag/schema.sql   (or: python ingest.py --init)

create extension if not exists vector;

create table if not exists law_chunks (
  id bigserial primary key,
  -- law: text of a proclamation; lawyer_note: written and approved by a lawyer;
  -- seed_summary: short starter summaries, used only when RAG_INCLUDE_UNAPPROVED=true.
  source text not null check (source in ('law', 'lawyer_note', 'seed_summary')),
  law_name text not null,
  article text not null,
  title text not null default '',
  language text not null default 'en' check (language in ('en', 'am', 'om', 'ti')),
  content text not null,
  version text not null default '',
  approved boolean not null default false,
  chunk_no integer not null default 0,
  embedding vector(1024) not null,
  search tsvector generated always as (to_tsvector('simple', coalesce(title, '') || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  unique (source, law_name, article, language, version, chunk_no)
);

create index if not exists law_chunks_embedding_hnsw on law_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists law_chunks_search_gin on law_chunks using gin (search);
create index if not exists law_chunks_approved on law_chunks (approved, source);
