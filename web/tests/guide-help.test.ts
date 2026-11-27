import { expect, test } from 'vitest';
import { helpLine, neededCategories } from '@/lib/server/guide';

test('"my husband beats me" points to health and legal help in every language', () => {
  for (const msg of ['My husband beats me', 'ባለቤቴ ይደበድበኛል', 'Abbaan manaa koo na rukuta', 'ሰብኣየ ይወቕዓኒ']) {
    expect(neededCategories(msg)).toEqual(['health', 'legal', 'protection']);
  }
  expect(helpLine('ባለቤቴ ይደበድበኛል', 'am')).toContain('ነጻ የሕግ ድጋፍ');
  expect(helpLine('hello', 'en')).toBe('');
});

test('no extra help line when the reply already names help', () => {
  expect(helpLine('ባለቤቴ ይደበድበኛል', 'am', 'ነፃ የሕግ ድጋፍ ማግኘት ትችያለሽ።')).toBe('');
  expect(helpLine('ባለቤቴ ይደበድበኛል', 'am', 'አሁን ደህና ነሽ?')).toMatch(/።$/);
});
