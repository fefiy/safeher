// Server only. Know your rights topics in her language. The translations are drafts
// (scripts/translate-dictionary.ts); law names and article numbers always stay as written.
import { LAW_ARTICLES, RIGHTS_TOPICS, type LawArticle, type RightsTopic } from '@/lib/rights';
import type { Language } from '@/lib/types';
import am from '@/lib/i18n/locales/rights.am.json';
import om from '@/lib/i18n/locales/rights.om.json';
import ti from '@/lib/i18n/locales/rights.ti.json';

type Localized = {
  topics: Record<string, { title: string; points: string[] }>;
  articles: Record<string, { title: string; summary: string }>;
};
const BY_LANG: Partial<Record<Language, Localized>> = { am, om, ti };

export function rightsContent(locale: Language): { topics: RightsTopic[]; articles: Map<string, LawArticle> } {
  const l = BY_LANG[locale];
  const topics = RIGHTS_TOPICS.map((t) => ({ ...t, ...(l?.topics[t.id] ?? {}) }));
  const articles = new Map(LAW_ARTICLES.map((a) => [a.id, { ...a, ...(l?.articles[a.id] ?? {}) }]));
  return { topics, articles };
}
