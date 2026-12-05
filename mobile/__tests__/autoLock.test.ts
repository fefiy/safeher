import { AUTO_LOCK_MS, shouldAutoLock } from '../src/navigation/autoLock';
import { SOS } from '../src/sos/SOS';

test('auto-lock only after 1 minute away', () => {
  const now = 1_000_000;
  expect(shouldAutoLock(null, now)).toBe(false);
  expect(shouldAutoLock(now - AUTO_LOCK_MS + 1, now)).toBe(false);
  expect(shouldAutoLock(now - AUTO_LOCK_MS, now)).toBe(true);
});

test('SOS stub reports state and resets', async () => {
  jest.useFakeTimers();
  await SOS.start({ userId: 'u', apiBaseUrl: 'x', authToken: 't', pin: '1357', testContactPhone: null });
  await SOS.trigger('button');
  jest.advanceTimersByTime(5000);
  await SOS.reset();
  // After "Delete everything" the old PIN no longer works.
  expect(await SOS.imSafe('1357')).toBe(false);
  expect(await SOS.testSms('0911234567')).toBe(false);
  jest.useRealTimers();
});
