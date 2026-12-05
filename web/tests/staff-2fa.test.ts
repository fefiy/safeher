import { beforeAll, describe, expect, test } from 'vitest';
import { issueTwoStep, twoStepFromHeader, verifyTwoStep, TWO_STEP_COOKIE } from '@/lib/server/staff-2fa';

describe('staff two-step cookie', () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = 'test-secret-for-two-step';
  });

  const user = '7c2a1f00-0000-4000-8000-000000000001';

  test('accepts a fresh cookie for the same user', () => {
    expect(verifyTwoStep(issueTwoStep(user), user)).toBe(true);
  });

  test('rejects another user, an expired cookie and a forged signature', () => {
    const value = issueTwoStep(user);
    expect(verifyTwoStep(value, '7c2a1f00-0000-4000-8000-000000000002')).toBe(false);
    expect(verifyTwoStep(issueTwoStep(user, Date.now() - 13 * 3_600_000), user)).toBe(false);
    expect(verifyTwoStep(value.slice(0, -2) + 'xx', user)).toBe(false);
    expect(verifyTwoStep(undefined, user)).toBe(false);
  });

  test('reads the cookie from a Cookie header', () => {
    const value = issueTwoStep(user);
    expect(twoStepFromHeader(`a=1; ${TWO_STEP_COOKIE}=${value}; b=2`)).toBe(value);
    expect(twoStepFromHeader('a=1')).toBeNull();
  });
});
