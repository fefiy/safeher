import { mockApi, MOCK_OTP_CODE } from '../src/api/mock';
import { ApiError } from '../src/api/errors';

jest.setTimeout(10000);

test('OTP verify accepts only the mock code', async () => {
  const ok = await mockApi.verifyOtp({ phone: '+251911234567', code: MOCK_OTP_CODE, pin: '1234', language: 'am' });
  expect(ok.user.language).toBe('am');
  await expect(
    mockApi.verifyOtp({ phone: '+251911234567', code: '000000', pin: '1234', language: 'am' }),
  ).rejects.toEqual(new ApiError('invalid'));
});

test('a report gets a case code that can be looked up and referred', async () => {
  const { caseCode, report } = await mockApi.createReport({
    abuseType: 'physical',
    description: 'test',
    occurredAt: new Date().toISOString(),
    consent: 'want_help',
  });
  expect(caseCode).toMatch(/^SS-\d{4}$/);

  const status = await mockApi.getReport(caseCode.toLowerCase());
  expect(status.report.status).toBe('received');
  expect(status.referrals).toHaveLength(0);
  // The status lookup never returns the description.
  expect(JSON.stringify(status)).not.toContain('test');

  await mockApi.createReferral({ caseCode, serviceId: 'srv-2' });
  await mockApi.createReferral({ reportId: report.id, serviceId: 'srv-1' });
  expect((await mockApi.getReport(caseCode)).referrals).toHaveLength(2);
});

test('unknown case code is not_found', async () => {
  await expect(mockApi.getReport('SS-0000')).rejects.toEqual(new ApiError('not_found'));
});

test('nearby services are sorted by distance and filter by category', async () => {
  const all = await mockApi.nearbyServices({ lat: 9.0054, lng: 38.7578 });
  expect(all.services[0].id).toBe('srv-1');
  const legal = await mockApi.nearbyServices({ lat: 9.0, lng: 38.7 }, 'legal');
  expect(legal.services.every((s) => s.category === 'legal')).toBe(true);
});

test('guide shows SOS on danger words', async () => {
  expect((await mockApi.guide({ message: 'he has a knife', language: 'en' })).showSOS).toBe(true);
  expect((await mockApi.guide({ message: 'I need a lawyer', language: 'en' })).showSOS).toBe(false);
});

test('rights: answer with citations, fallback, and SOS', async () => {
  const answer = await mockApi.rightsAsk({ text: 'My husband beats me', language: 'en' });
  expect(answer.type).toBe('answer');
  if (answer.type === 'answer') {
    expect(answer.citations[0].article).toBe('Art. 564');
  }
  const fallback = await mockApi.rightsAsk({ text: 'how do I register a business', language: 'en' });
  expect(fallback.type).toBe('fallback');
  expect((await mockApi.rightsAsk({ text: 'he has a knife', language: 'en' })).type).toBe('sos');
});

test('ask a lawyer: question code can be checked', async () => {
  const { code } = await mockApi.createLegalQuestion({ question: 'Can I keep the house?', language: 'am' });
  expect(code).toMatch(/^Q-\d{4}$/);
  const { question } = await mockApi.getLegalQuestion(code.toLowerCase());
  expect(question.status).toBe('open');
  expect(question.lawyerAnswer).toBeNull();
  await expect(mockApi.getLegalQuestion('Q-0000')).rejects.toEqual(new ApiError('not_found'));
});
