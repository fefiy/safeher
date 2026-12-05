/**
 * Ethiopian mobile numbers → E.164 (+2519…/+2517…), or null.
 * Same rules as mobile/src/utils/validation.ts.
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, '');
  let local: string | null = null;
  if (/^\+251[79]\d{8}$/.test(digits)) local = digits.slice(4);
  else if (/^251[79]\d{8}$/.test(digits)) local = digits.slice(3);
  else if (/^0[79]\d{8}$/.test(digits)) local = digits.slice(1);
  else if (/^[79]\d{8}$/.test(digits)) local = digits;
  return local ? `+251${local}` : null;
}

/** Never send anything to the national emergency number from tests or contacts. */
export function isEmergencyNumber(input: string): boolean {
  return input.replace(/\D/g, '') === '991';
}

/** Random code like SS-4821 (cases) or Q-7315 (legal questions). */
export function randomCode(prefix: 'SS' | 'Q', digits = 4, rand: () => number = Math.random): string {
  const min = 10 ** (digits - 1);
  return `${prefix}-${Math.floor(min + rand() * (9 * min))}`;
}

export function normalizeCaseCode(input: string): string | null {
  const m = input.trim().toUpperCase().match(/^SS-?(\d{4,6})$/);
  return m ? `SS-${m[1]}` : null;
}

export function normalizeQuestionCode(input: string): string | null {
  const m = input.trim().toUpperCase().match(/^Q-?(\d{4,6}|[A-HJ-NP-Z2-9]{6,8})$/);
  return m ? `Q-${m[1]}` : null;
}
