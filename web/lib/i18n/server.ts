import { cookies } from 'next/headers';
import type { Language } from '@/lib/types';
import { getDictionary } from './dictionaries';

export const LANG_COOKIE = 'lang';
const SUPPORTED: Language[] = ['en', 'am', 'om', 'ti'];

export async function getLocale(): Promise<Language> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return SUPPORTED.includes(value as Language) ? (value as Language) : 'en';
}

export async function getT() {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}
