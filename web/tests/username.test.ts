import { describe, expect, it } from 'vitest';
import {
  isUsernameEmail,
  isValidUsername,
  loginEmail,
  normalizeUsername,
  usernameFromEmail,
  usernameToEmail,
} from '@/lib/username';

describe('survivor usernames', () => {
  it('accepts simple names and rejects unsafe or odd ones', () => {
    expect(isValidUsername('sunflower_22')).toBe(true);
    expect(isValidUsername('a.b-c')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('_hidden')).toBe(false);
    expect(isValidUsername('has space')).toBe(false);
    expect(isValidUsername('x@y')).toBe(false);
    expect(isValidUsername('a'.repeat(31))).toBe(false);
  });

  it('maps a username to an undeliverable email and back', () => {
    const email = usernameToEmail('  Sunflower ');
    expect(email).toBe('sunflower@users.safeher.invalid');
    expect(isUsernameEmail(email)).toBe(true);
    expect(usernameFromEmail(email)).toBe('sunflower');
    expect(usernameFromEmail('staff@example.org')).toBeNull();
    expect(normalizeUsername(' AbC ')).toBe('abc');
  });

  it('lets staff keep signing in with their email', () => {
    expect(loginEmail('worker@clinic.org')).toBe('worker@clinic.org');
    expect(loginEmail('Sunflower')).toBe('sunflower@users.safeher.invalid');
  });
});
