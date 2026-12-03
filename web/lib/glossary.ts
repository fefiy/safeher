// Words about violence that a translation must never soften. Machine translation into
// Amharic once turned "rape" into "beating" (ድብደባ). A translation of text containing the
// English term must contain the required word, or it is rejected and English is shown.
import type { Language } from '@/lib/types';

interface Term {
  en: RegExp;
  must: RegExp;
  hint: string;
}

export const SAFETY_GLOSSARY: Partial<Record<Language, Term[]>> = {
  am: [
    { en: /\brap(e|ed|ing|ist)\b/i, must: /መድፈር|ደፈረ|ደፈራ/, hint: 'rape = አስገድዶ መድፈር (never ድብደባ, which means beating)' },
    { en: /\bsexual/i, must: /ፆታ|ጾታ|ወሲብ/, hint: 'sexual violence = ፆታዊ ጥቃት' },
    { en: /circumcision|\bFGM\b/i, must: /ግርዛት/, hint: 'female circumcision = የሴት ልጅ ግርዛት' },
  ],
  om: [
    { en: /\brap(e|ed|ing|ist)\b/i, must: /gudeed/i, hint: 'rape = gudeeddii (never reebuu, which means beating)' },
    { en: /\bsexual/i, must: /saal/i, hint: 'sexual violence = miidhaa saalaa' },
    { en: /circumcision|\bFGM\b/i, must: /dhaqna|kittaa/i, hint: 'female circumcision = dhaqna qabaa dubartootaa' },
  ],
};

export function glossaryHint(lang: Language): string {
  const terms = SAFETY_GLOSSARY[lang] ?? [];
  return terms.length ? `Required terms: ${terms.map((g) => g.hint).join('; ')}.` : '';
}

/** False when the translation dropped a required term. */
export function keepsSafetyTerms(lang: Language, source: string, translation: string): boolean {
  return !(SAFETY_GLOSSARY[lang] ?? []).some((g) => g.en.test(source) && !g.must.test(translation));
}
