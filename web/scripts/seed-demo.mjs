// Seeds organisations, demo services and one test account per staff role.
// Usage (from web/):  node --env-file=.env scripts/seed-demo.mjs
// Generated passwords are written to supabase/.seed-accounts.local.json (git-ignored).
//
// The mobile team's 4 existing services are linked to organisations so staff can be
// attached to them. Extra services are clearly marked DEMO. Nothing existing is deleted.

import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const OUT = path.join(process.cwd(), 'supabase', '.seed-accounts.local.json');
const existing = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};

function check(error, what) {
  if (error) {
    console.error(`Failed: ${what}`, error);
    process.exit(1);
  }
}

async function upsertOrg(name, type) {
  const { data, error } = await db.from('organizations').select('id').eq('name', name).maybeSingle();
  check(error, `find org ${name}`);
  if (data) return data.id;
  const { data: created, error: e2 } = await db.from('organizations').insert({ name, type }).select('id').single();
  check(e2, `create org ${name}`);
  return created.id;
}

/** Attach an existing service (by slug) to an organisation. Returns false if missing. */
async function linkService(slug, org_id, extra = {}) {
  const { data, error } = await db.from('services').update({ org_id, ...extra }).eq('slug', slug).select('id');
  check(error, `link service ${slug}`);
  return (data ?? []).length > 0;
}

async function upsertDemoService(org_id, s) {
  const { data, error } = await db.from('services').select('id').eq('slug', s.slug).maybeSingle();
  check(error, `find service ${s.slug}`);
  if (data) return data.id;
  const { data: created, error: e2 } = await db
    .from('services')
    .insert({
      slug: s.slug,
      org_id,
      name: s.name,
      category: s.category,
      description: 'DEMO service for testing — not a real place.',
      address: 'Addis Ababa (demo)',
      phone: '+251 000 000 000',
      hours: s.open_24h ? '24 hours' : 'Mon–Fri 8:30–17:30',
      open_24h: s.open_24h,
      languages: ['am', 'en'],
      lat: s.lat,
      lng: s.lng,
      location: `SRID=4326;POINT(${s.lng} ${s.lat})`,
      active: true,
    })
    .select('id')
    .single();
  check(e2, `create service ${s.slug}`);
  return created.id;
}

async function upsertStaff(email, full_name, role, org_id, service_type) {
  let password = existing[email]?.password;
  const { data: list, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  check(error, 'list users');
  let user = list.users.find((u) => u.email === email);
  if (!user) {
    password = randomBytes(9).toString('base64url');
    const { data, error: e2 } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
    });
    check(e2, `create user ${email}`);
    user = data.user;
  }
  const { error: e3 } = await db
    .from('profiles')
    .upsert({ id: user.id, full_name, role, org_id, service_type });
  check(e3, `set profile ${email}`);
  existing[email] = { role, password: password ?? '(unchanged — see earlier run)' };
}

// Organisations for the mobile team's existing services
const gandhi = await upsertOrg('Gandhi Memorial One-Stop Center', 'one_stop');
const ewla = await upsertOrg('Ethiopian Women Lawyers Association (EWLA)', 'legal');
const awsad = await upsertOrg('AWSAD', 'shelter');
const police = await upsertOrg('Addis Ababa Police — Women & Children Unit', 'police');
const bureau = await upsertOrg('DEMO Women Affairs Bureau', 'government');

await linkService('gandhi-one-stop-center', gandhi, { open_24h: true });
await linkService('ewla', ewla);
await linkService('awsad-safe-house', awsad);
await linkService('aa-police-women-children', police);

// Extra demo services for categories the mobile data does not cover yet
await upsertDemoService(gandhi, { slug: 'demo-health-24h', name: 'DEMO Health Centre (24h)', category: 'health', open_24h: true, lat: 9.0152, lng: 38.7469 });
await upsertDemoService(awsad, { slug: 'demo-counselling', name: 'DEMO Counselling Centre', category: 'psychosocial', open_24h: false, lat: 9.0055, lng: 38.7801 });
await upsertDemoService(bureau, { slug: 'demo-womens-association', name: "DEMO Women's Association", category: 'association', open_24h: false, lat: 9.0302, lng: 38.7578 });

// One test account per staff role
await upsertStaff('casemanager@safeher.test', 'Demo Case Manager', 'case_manager', gandhi, 'one_stop');
await upsertStaff('health@safeher.test', 'Demo Nurse', 'provider', gandhi, 'health');
await upsertStaff('lawyer@safeher.test', 'Demo Lawyer', 'provider', ewla, 'legal');
await upsertStaff('counsellor@safeher.test', 'Demo Counsellor', 'provider', awsad, 'psychosocial');
await upsertStaff('police@safeher.test', 'Demo Police Officer', 'provider', police, 'police');
await upsertStaff('frontline@safeher.test', 'Demo Frontline Worker', 'frontline', null, null);
await upsertStaff('orgadmin@safeher.test', 'Demo Org Admin', 'org_admin', gandhi, null);
await upsertStaff('coordinator@safeher.test', 'Demo Coordinator', 'coordinator', bureau, null);
await upsertStaff('admin@safeher.test', 'Demo Sysadmin', 'sysadmin', null, null);

fs.writeFileSync(OUT, JSON.stringify(existing, null, 2));
console.log(`Seeded. Test logins saved to ${path.relative(process.cwd(), OUT)}`);
