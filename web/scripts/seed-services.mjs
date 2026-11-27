#!/usr/bin/env node
/**
 * Loads docs/services.json into the Supabase `services` table (upsert by slug).
 *
 *   cd web && npm run seed:services
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from web/.env.local or web/.env.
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

const CATEGORIES = new Set(['health', 'legal', 'psychosocial', 'protection']);
const file = JSON.parse(readFileSync(join(webDir, '..', 'docs', 'services.json'), 'utf8'));
const rows = (file.services ?? file).map((s, i) => {
  if (!s.slug || !s.name || !CATEGORIES.has(s.category) || typeof s.lat !== 'number' || typeof s.lng !== 'number') {
    throw new Error(`docs/services.json entry ${i} is missing slug, name, a valid category, lat or lng`);
  }
  return {
    slug: s.slug,
    name: s.name,
    category: s.category,
    address: s.address ?? '',
    phone: s.phone ?? '',
    hours: s.hours ?? '',
    lat: s.lat,
    lng: s.lng,
    active: s.active ?? true,
  };
});

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { error, count } = await supabase
  .from('services')
  .upsert(rows, { onConflict: 'slug', count: 'exact' });

if (error) {
  console.error('Seed failed:', error.message);
  process.exit(1);
}
console.log(`Seeded ${count ?? rows.length} services.`);
