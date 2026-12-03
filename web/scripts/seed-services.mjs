#!/usr/bin/env node
/**
 * Loads docs/services.json into the Supabase `services` table (upsert by slug).
 *
 *   cd web && npm run seed:services
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from web/.env.local or web/.env.
 * Run after all migrations (init, then the website ones): it fills the website columns
 * open_24h, languages, description and last_verified_at too.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = join(here, '..');

for (const file of ['.env.local', '.env']) {
  const p = join(webDir, file);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const CATEGORIES = new Set([
  'health', 'legal', 'psychosocial', 'protection', // mobile (init.sql)
  'one_stop', 'police', 'shelter', 'association', 'livelihood', // website migration 1
]);
const LANGUAGES = new Set(['en', 'am', 'om', 'ti']);
// Before the website migrations the database only has the mobile categories and columns.
const MOBILE_CATEGORY = {
  one_stop: 'health', police: 'protection', shelter: 'protection', association: 'psychosocial', livelihood: 'psychosocial',
};

const supabase = createClient(url, key, { auth: { persistSession: false } });
const probe = await supabase.from('services').select('open_24h').limit(1);
const website = !probe.error;
if (!website) {
  console.log('Website migrations not applied yet: seeding mobile categories only. Run this again after them.');
}

const file = JSON.parse(readFileSync(join(webDir, '..', 'docs', 'services.json'), 'utf8'));
const rows = (file.services ?? file).map((s, i) => {
  if (!s.slug || !s.name || !CATEGORIES.has(s.category) || typeof s.lat !== 'number' || typeof s.lng !== 'number') {
    throw new Error(`docs/services.json entry ${i} is missing slug, name, a valid category, lat or lng`);
  }
  const base = {
    slug: s.slug,
    name: s.name,
    category: website ? s.category : (MOBILE_CATEGORY[s.category] ?? s.category),
    address: s.address ?? '',
    phone: s.phone ?? '',
    hours: s.hours ?? '',
    lat: s.lat,
    lng: s.lng,
    active: s.active ?? true,
  };
  if (!website) return base;
  return {
    ...base,
    open_24h: Boolean(s.open24h),
    languages: (s.languages ?? ['am']).filter((l) => LANGUAGES.has(l)),
    description: s.description ?? null,
    // Only places someone has called and checked count as verified; otherwise keep the
    // date a staff member may already have set in the portal.
    ...(s.verified === true ? { last_verified_at: new Date().toISOString() } : {}),
  };
});

const slugs = new Set();
for (const r of rows) {
  if (slugs.has(r.slug)) throw new Error(`docs/services.json has the slug ${r.slug} twice`);
  slugs.add(r.slug);
}

// One bulk upsert sends the same columns for every row, so rows with and without
// last_verified_at go separately (a missing value would otherwise be written as null).
let seeded = 0;
for (const batch of [rows.filter((r) => 'last_verified_at' in r), rows.filter((r) => !('last_verified_at' in r))]) {
  if (batch.length === 0) continue;
  const { error, count } = await supabase.from('services').upsert(batch, { onConflict: 'slug', count: 'exact' });
  if (error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  }
  seeded += count ?? batch.length;
}
console.log(`Seeded ${seeded} services.`);
