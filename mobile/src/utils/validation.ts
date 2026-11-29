/**
 * Ethiopian mobile numbers: +2519XXXXXXXX / +2517XXXXXXXX, 09XXXXXXXX / 07XXXXXXXX,
 * or 9XXXXXXXX / 7XXXXXXXX. Returns E.164 (+251...) or null.
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, '');
  let local: string | null = null;
  if (/^\+251[79]\d{8}$/.test(digits)) {
    local = digits.slice(4);
  } else if (/^251[79]\d{8}$/.test(digits)) {
    local = digits.slice(3);
  } else if (/^0[79]\d{8}$/.test(digits)) {
    local = digits.slice(1);
  } else if (/^[79]\d{8}$/.test(digits)) {
    local = digits;
  }
  return local ? `+251${local}` : null;
}

/** Never allow the national emergency number as a test or trusted contact. */
export function isBlockedEmergencyNumber(input: string): boolean {
  return input.replace(/\D/g, '') === '991';
}

/** PIN used only to cancel SOS / confirm "I'm safe": 4–6 digits. */
export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** Case code like SS-4821. Accepts lower case and a missing dash. */
export function normalizeCaseCode(input: string): string | null {
  const m = input.trim().toUpperCase().match(/^SS-?(\d{4,6})$/);
  return m ? `SS-${m[1]}` : null;
}

/** Shows only the last 2 digits, e.g. +251 ••• ••• •34. */
export function maskPhone(phone: string): string {
  return `${phone.slice(0, 4)} ••• ••• •${phone.slice(-2)}`;
}

export function normalizeQuestionCode(input: string): string | null {
  const m = input.trim().toUpperCase().match(/^Q-?(\d{4,6})$/);
  return m ? `Q-${m[1]}` : null;
}
