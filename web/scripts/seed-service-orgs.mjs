// Gives every service its own verified organisation and one approved staff login.
// Usage (from web/):  node --env-file=.env scripts/seed-service-orgs.mjs
// Needs the website migrations applied first (supabase/apply/step-1 … step-4).
// Logins (email-confirmed) are written to supabase/.seed-accounts.local.json (git-ignored).
// Safe to re-run: services that already have an org keep it, existing users are reused.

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
const accounts = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};

function check(error, what) {
  if (error) {
    console.error(`Failed: ${what}`, error);
    process.exit(1);
  }
}

// Which needs an organisation covers, from its service's category.
const NEEDS = {
  one_stop: ['health', 'psychosocial'],
  health: ['health'],
  psychosocial: ['psychosocial'],
  legal: ['legal'],
  police: ['police'],
  protection: ['protection', 'police'],
  shelter: ['shelter'],
  association: ['livelihood'],
  livelihood: ['livelihood'],
};

// Mobile staff table only knows caseworker | lawyer.
const mobileRole = (category) => (category === 'legal' ? 'lawyer' : 'caseworker');

const { data: services, error: sErr } = await db
  .from('services')
  .select('id, slug, name, category, org_id')
  .order('name');
check(sErr, 'list services');

// All existing auth users, by email.
const users = new Map();
for (let page = 1; ; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  check(error, 'list users');
  for (const u of data.users) users.set(u.email, u);
  if (data.users.length < 1000) break;
}

const now = new Date().toISOString();
let orgsCreated = 0;
let usersCreated = 0;

for (const s of services) {
  // 1. Organisation (verified = its service gets last_verified_at)
  let org_id = s.org_id;
  const isNew = !org_id;
  if (!org_id) {
    const { data, error } = await db
      .from('organizations')
      .insert({ name: s.name, type: s.category })
      .select('id')
      .single();
    check(error, `create org for ${s.name}`);
    org_id = data.id;
    orgsCreated++;
  }
  // Verified (needs the redesign migration, 20261206000001).
  const { error: vErr } = await db
    .from('organizations')
    // An organisation that already existed (e.g. from seed-demo) keeps its own needs.
    .update({ status: 'verified', verified_at: now, ...(isNew ? { needs: NEEDS[s.category] ?? [] } : {}) })
    .eq('id', org_id);
  check(vErr, `verify org for ${s.name}`);
  const { error: linkErr } = await db
    .from('services')
    .update({ org_id, last_verified_at: now, active: true, review_status: 'approved' })
    .eq('id', s.id);
  check(linkErr, `link service ${s.name}`);

  // 2. Approved staff login (email already confirmed)
  const handle = (s.slug || s.id.slice(0, 8)).toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const email = `staff-${handle}@safeher.test`;
  const full_name = `${s.name} Staff`;
  let user = users.get(email);
  if (!user) {
    const password = randomBytes(9).toString('base64url');
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
    });
    check(error, `create user ${email}`);
    user = data.user;
    users.set(email, user);
    accounts[email] = { role: 'provider', service: s.name, password };
    usersCreated++;
  } else if (!user.email_confirmed_at) {
    const { error } = await db.auth.admin.updateUserById(user.id, { email_confirm: true });
    check(error, `confirm ${email}`);
  }

  const { error: pErr } = await db
    .from('profiles')
    .upsert({ id: user.id, full_name, role: 'provider', org_id, service_type: s.category });
  check(pErr, `profile ${email}`);

  // Mobile app's staff table, so the same person works there too.
  const { error: stErr } = await db
    .from('staff')
    .upsert({ id: user.id, service_id: s.id, email, role: mobileRole(s.category) });
  check(stErr, `mobile staff ${email}`);
}

fs.writeFileSync(OUT, JSON.stringify(accounts, null, 2));
console.log(
  `${services.length} services: ${orgsCreated} new organisations, ${usersCreated} new staff logins.\n` +
    `Logins saved to ${path.relative(process.cwd(), OUT)}`,
);
