import { SOS, type SosEvent } from '../src/sos/SOS';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function setup() {
  const events: SosEvent[] = [];
  const off = SOS.addListener((e) => events.push(e));
  await SOS.start({ userId: 'u', apiBaseUrl: 'x', authToken: 't', pin: '2468', testContactPhone: null });
  return { events, off };
}

test('stub counts down 5 s, then becomes active; I am safe needs the right PIN', async () => {
  expect(SOS.isNative).toBe(false);
  const { events, off } = await setup();
  await SOS.trigger('button');
  expect(events[0]).toEqual({ type: 'countdown', secondsLeft: 5 });
  jest.advanceTimersByTime(5000);
  expect(events.at(-1)).toEqual({ type: 'started', trigger: 'button' });

  expect(await SOS.imSafe('0000')).toBe(false);
  expect(await SOS.imSafe('2468')).toBe(true);
  expect(events.at(-1)).toEqual({ type: 'safe' });
  off();
});

test('PIN cancels during the countdown', async () => {
  const { events, off } = await setup();
  await SOS.trigger('power');
  jest.advanceTimersByTime(2000);
  expect(await SOS.cancel('2468')).toBe(true);
  jest.advanceTimersByTime(5000);
  expect(events.some((e) => e.type === 'started')).toBe(false);
  expect(events.at(-1)).toEqual({ type: 'cancelled' });
  off();
});
