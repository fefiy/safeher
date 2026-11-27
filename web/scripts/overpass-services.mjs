#!/usr/bin/env node
/**
 * Track D1: export candidate places in Addis Ababa from OpenStreetMap (Overpass API)
 * into docs/services.candidates.json. Nothing here is "checked": a teammate must call
 * or visit each place, fix name / phone / hours, then copy the good ones into
 * docs/services.json (20–30 places) and run `npm run seed:services`.
 *
 *   cd web && npm run export:osm
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', 'docs', 'services.candidates.json');

// Addis Ababa bounding box (south, west, north, east).
const BBOX = '8.83,38.63,9.10,38.92';
const QUERY = `[out:json][timeout:60];
(
  nwr["amenity"="police"](${BBOX});
  nwr["amenity"="hospital"](${BBOX});
  nwr["amenity"="clinic"](${BBOX});
  nwr["healthcare"="centre"](${BBOX});
  nwr["social_facility"~"shelter|outreach"](${BBOX});
  nwr["office"="ngo"]["name"~"women|Women|ሴቶች|legal|Legal|EWLA",i](${BBOX});
);
out center tags;`;

// Public Overpass servers, tried in order (the main one is often busy).
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function category(tags) {
  if (tags.amenity === 'police') return 'protection';
  if (tags.social_facility) return 'psychosocial';
  if (tags.office === 'ngo') return /legal|ewla/i.test(tags.name ?? '') ? 'legal' : 'psychosocial';
  return 'health';
}

function slugify(s, id) {
  const base = s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base ? `${base}-${id}` : `osm-${id}`;
}

let data = null;
for (const endpoint of ENDPOINTS) {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'safeher-services-export/0.1' },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(90_000),
    });
    if (res.ok) {
      data = await res.json();
      break;
    }
    console.warn(`${new URL(endpoint).host} answered ${res.status}, trying the next server…`);
  } catch {
    console.warn(`${new URL(endpoint).host} did not answer, trying the next server…`);
  }
}
if (!data) {
  console.error('No Overpass server answered. Try again in a few minutes.');
  process.exit(1);
}
const { elements = [] } = data;

const seen = new Set();
const services = elements
  .map((e) => {
    const t = e.tags ?? {};
    const name = t['name:en'] || t.name;
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!name || lat == null || lng == null) return null;
    const address = [t['addr:street'], t['addr:subdistrict'] || t['addr:suburb'], 'Addis Ababa']
      .filter(Boolean)
      .join(', ');
    return {
      slug: slugify(name, e.id),
      name,
      ...(t['name:am'] && t['name:am'] !== name ? { nameAm: t['name:am'] } : {}),
      category: category(t),
      address,
      phone: t.phone || t['contact:phone'] || '',
      hours: t.opening_hours || '',
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      source: `osm:${e.type}/${e.id}`,
      verified: false,
    };
  })
  .filter((s) => s && !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()))
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

writeFileSync(
  out,
  JSON.stringify(
    {
      _note:
        'Unchecked candidates from OpenStreetMap (© OpenStreetMap contributors, ODbL). Check each place, then copy good ones into docs/services.json.',
      exportedAt: new Date().toISOString(),
      services,
    },
    null,
    2,
  ) + '\n',
);
const counts = services.reduce((m, s) => ({ ...m, [s.category]: (m[s.category] ?? 0) + 1 }), {});
console.log(`Wrote ${services.length} candidates to docs/services.candidates.json`, counts);
