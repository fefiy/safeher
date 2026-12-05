// Survivors sign in with a username and password, never an email: an email inbox may be
// read by the person she is hiding from, and confirmation or reset emails would show that
// she has an account. Supabase Auth needs an email, so each username maps to an address
// on the reserved `.invalid` domain (RFC 2606), which can never receive mail. Accounts are
// created server-side with the email already confirmed, so Supabase never tries to send one.

export const USERNAME_EMAIL_DOMAIN = 'users.safeher.invalid';

/** 3–30 characters: lowercase letters, digits, dot, underscore, hyphen; starts with a letter or digit. */
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_RE.test(username);
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${USERNAME_EMAIL_DOMAIN}`;
}

/** True for accounts created with a username (they have no real email). */
export function isUsernameEmail(email: string | null | undefined): boolean {
  return Boolean(email?.toLowerCase().endsWith(`@${USERNAME_EMAIL_DOMAIN}`));
}

/** The username for a username account, otherwise null. */
export function usernameFromEmail(email: string | null | undefined): string | null {
  return email && isUsernameEmail(email) ? email.slice(0, email.indexOf('@')) : null;
}

/**
 * What the login box was given: a username (survivors) or an email (staff, and survivors
 * who signed up with email before usernames existed).
 */
export function loginEmail(identifier: string): string {
  const id = identifier.trim();
  return id.includes('@') ? id : usernameToEmail(id);
}
