import { SOS } from '../src/sos/SOS';

test('without the native module the voice code word reports itself unavailable', async () => {
  const s = await SOS.voice.status();
  expect(s).toEqual({ available: false, enrolled: false, enabled: false, samplesNeeded: 5 });
  expect(await SOS.voice.enrollRecord()).toEqual({ ok: false, reason: 'no_mic' });
  expect(await SOS.voice.test()).toEqual({ ok: false, reason: 'not_enrolled' });
});
