// Seeds one test account per role, plus verified demo organisations and services.
// Usage (from web/):  node --env-file=.env scripts/seed-demo.mjs
//
// Every test account uses the password Test@123 (override with SEED_PASSWORD) and has its
// email confirmed. They are @safeher.test addresses: never use these on production.
// The list is also written to supabase/.seed-accounts.local.json (git-ignored) for the
// portal's demo role switcher.
//
// Part 1 (logins) works on any database. Part 2 (roles, organisations, services) needs the
// website migrations: supabase/apply step-1 … step-4. Safe to re-run; nothing is deleted.

import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}
const PASSWORD = process.env.SEED_PASSWORD || 'Test@123';
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function check(error, what) {
  if (error) {
    console.error(`Failed: ${what}`, error.message ?? error);
    process.exit(1);
  }
}

// One account per persona (docs/hackathon/00-shared-contract.md).
// org: key into ORGS below, or null.
const ACCOUNTS = [
  { email: 'admin@safeher.test', name: 'Demo System Admin', role: 'sysadmin', org: null, type: null },
  { email: 'partner@safeher.test', name: 'Demo Partner Admin', role: 'coordinator', org: null, type: null },
  { email: 'caseadmin@safeher.test', name: 'Demo Case Admin', role: 'case_manager', org: null, type: null },
  { email: 'health@safeher.test', name: 'Demo Nurse', role: 'provider', org: 'gandhi', type: 'health' },
  { email: 'police@safeher.test', name: 'Demo Police Officer', role: 'provider', org: 'police', type: 'police' },
  { email: 'lawyer@safeher.test', name: 'Demo Lawyer', role: 'provider', org: 'ewla', type: 'legal' },
  { email: 'counsellor@safeher.test', name: 'Demo Counsellor', role: 'provider', org: 'awsad', type: 'psychosocial' },
  { email: 'survivor@safeher.test', name: 'Demo Survivor', role: 'survivor', org: null, type: null },
];

const ORGS = {
  gandhi: { name: 'Gandhi Memorial One-Stop Center', type: 'one_stop', needs: ['health', 'psychosocial'], service: 'gandhi-one-stop-center' },
  ewla: { name: 'Ethiopian Women Lawyers Association (EWLA)', type: 'legal', needs: ['legal'], service: 'ewla' },
  awsad: { name: 'AWSAD', type: 'shelter', needs: ['shelter', 'psychosocial'], service: 'awsad-safe-house' },
  police: { name: 'Addis Ababa Police — Women & Children Unit', type: 'police', needs: ['police', 'protection'], service: 'aa-police-women-children' },
  bureau: { name: 'DEMO Women Affairs Bureau', type: 'government', needs: ['livelihood'], service: null },
};

const DEMO_SERVICES = [
  { org: 'gandhi', slug: 'demo-health-24h', name: 'DEMO Health Centre (24h)', category: 'health', open_24h: true, lat: 9.0152, lng: 38.7469 },
  { org: 'awsad', slug: 'demo-counselling', name: 'DEMO Counselling Centre', category: 'psychosocial', open_24h: false, lat: 9.0055, lng: 38.7801 },
  { org: 'bureau', slug: 'demo-womens-association', name: "DEMO Women's Association", category: 'association', open_24h: false, lat: 9.0302, lng: 38.7578 },
];

// ---------------------------------------------------------------------------
// Part 1: logins (Supabase Auth). Password Test@123, email confirmed.
// ---------------------------------------------------------------------------
const users = new Map();
for (let page = 1; ; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  check(error, 'list users');
  for (const u of data.users) users.set(u.email, u);
  if (data.users.length < 1000) break;
}

for (const a of ACCOUNTS) {
  let user = users.get(a.email);
  if (!user) {
    const { data, error } = await db.auth.admin.createUser({
      email: a.email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: a.name },
    });
    check(error, `create ${a.email}`);
    user = data.user;
  } else {
    // Existing test login: reset to the shared test password and confirm the email.
    const { error } = await db.auth.admin.updateUserById(user.id, {
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: a.name },
    });
    check(error, `update ${a.email}`);
  }
  a.id = user.id;
}

const OUT = path.join(process.cwd(), 'supabase', '.seed-accounts.local.json');
const saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
for (const a of ACCOUNTS) saved[a.email] = { role: a.role, password: PASSWORD };
fs.writeFileSync(OUT, JSON.stringify(saved, null, 2));
console.log(`Part 1 done: ${ACCOUNTS.length} test logins (password ${PASSWORD}, email confirmed).`);

// ---------------------------------------------------------------------------
// Part 2: organisations, services and roles (needs the website migrations).
// ---------------------------------------------------------------------------
const probe = await db.from('organizations').select('id, status').limit(1);
const probe2 = await db.from('profiles').select('id').limit(1);
if (probe.error || probe2.error) {
  console.error(
    '\nPart 2 skipped: the website tables are missing\n' +
      `  (${(probe.error ?? probe2.error).message}).\n` +
      'Run supabase/apply step-1 … step-4 in the Supabase SQL Editor, then run this script again.\n' +
      'Until then every test account logs in as a survivor.',
  );
  process.exit(2);
}

const now = new Date().toISOString();
const orgIds = {};
for (const [k, o] of Object.entries(ORGS)) {
  const fields = { type: o.type, needs: o.needs, status: 'verified', verified_at: now };
  const { data, error } = await db.from('organizations').select('id').eq('name', o.name).maybeSingle();
  check(error, `find org ${o.name}`);
  if (data) {
    check((await db.from('organizations').update(fields).eq('id', data.id)).error, `verify org ${o.name}`);
    orgIds[k] = data.id;
  } else {
    const { data: created, error: e2 } = await db.from('organizations').insert({ name: o.name, ...fields }).select('id').single();
    check(e2, `create org ${o.name}`);
    orgIds[k] = created.id;
  }
  // Link the mobile team's existing service, if it is there.
  if (o.service) {
    const { error: e3 } = await db
      .from('services')
      .update({ org_id: orgIds[k], review_status: 'approved', last_verified_at: now, ...(k === 'gandhi' ? { open_24h: true } : {}) })
      .eq('slug', o.service);
    check(e3, `link service ${o.service}`);
  }
}

for (const s of DEMO_SERVICES) {
  const { data, error } = await db.from('services').select('id').eq('slug', s.slug).maybeSingle();
  check(error, `find service ${s.slug}`);
  if (data) continue;
  const { error: e2 } = await db.from('services').insert({
    slug: s.slug,
    org_id: orgIds[s.org],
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
    active: true,
    review_status: 'approved',
    last_verified_at: now,
  });
  check(e2, `create service ${s.slug}`);
}

for (const a of ACCOUNTS) {
  const { error } = await db.from('profiles').upsert({
    id: a.id,
    full_name: a.name,
    role: a.role,
    org_id: a.org ? orgIds[a.org] : null,
    service_type: a.type,
  });
  check(error, `profile ${a.email}`);
}

console.log('Part 2 done: roles, verified organisations and demo services.\n');
console.table(ACCOUNTS.map((a) => ({ email: a.email, role: a.role, organisation: a.org ? ORGS[a.org].name : '' })));
