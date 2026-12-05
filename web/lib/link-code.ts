// Walk-in cases: staff give her a case code + a one-time link code. Only a hash is stored.
import { createHash, randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

export function normalizeLinkCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashLinkCode(code: string): string {
  return createHash('sha256').update(`safeher-link:${normalizeLinkCode(code)}`).digest('hex');
}

/** 8 characters shown as XXXX-XXXX. */
export function newLinkCode(): string {
  let out = '';
  for (let i = 0; i < 8; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}
