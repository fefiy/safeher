import { validateContacts } from '../src/components/ContactsEditor';
import {
  isBlockedEmergencyNumber,
  isValidPin,
  maskPhone,
  normalizeCaseCode,
  normalizeEthiopianPhone,
} from '../src/utils/validation';

describe('normalizeEthiopianPhone', () => {
  test.each([
    ['0911234567', '+251911234567'],
    ['0911 234 567', '+251911234567'],
    ['+251 911 234 567', '+251911234567'],
    ['251711234567', '+251711234567'],
    ['911234567', '+251911234567'],
  ])('%s → %s', (input, out) => {
    expect(normalizeEthiopianPhone(input)).toBe(out);
  });

  test.each(['', '991', '0811234567', '09112345', '+1 555 123 4567'])('rejects %s', (input) => {
    expect(normalizeEthiopianPhone(input)).toBeNull();
  });
});

test('991 is blocked', () => {
  expect(isBlockedEmergencyNumber('991')).toBe(true);
  expect(isBlockedEmergencyNumber('9 9 1')).toBe(true);
  expect(isBlockedEmergencyNumber('0911234567')).toBe(false);
});

test('PIN is 4–6 digits', () => {
  expect(isValidPin('1234')).toBe(true);
  expect(isValidPin('123456')).toBe(true);
  expect(isValidPin('123')).toBe(false);
  expect(isValidPin('12a4')).toBe(false);
});

test('case codes', () => {
  expect(normalizeCaseCode('ss-4821')).toBe('SS-4821');
  expect(normalizeCaseCode(' SS4821 ')).toBe('SS-4821');
  expect(normalizeCaseCode('Q-7315')).toBeNull();
});

test('maskPhone keeps only the last 2 digits', () => {
  expect(maskPhone('+251911234567')).toBe('+251 ••• ••• •67');
});

describe('validateContacts', () => {
  test('accepts 1–3 contacts, skipping empty extra rows', () => {
    const r = validateContacts([
      { name: 'Hana', phone: '0911234567' },
      { name: '', phone: '' },
    ]);
    expect(r).toEqual({ ok: true, contacts: [{ name: 'Hana', phone: '+251911234567', order: 1 }] });
  });

  test('needs a first contact', () => {
    expect(validateContacts([{ name: '', phone: '' }]).ok).toBe(false);
  });

  test('refuses 991', () => {
    expect(validateContacts([{ name: 'Police', phone: '991' }])).toEqual({
      ok: false,
      error: 'signup.contactsNo991',
    });
  });
});
