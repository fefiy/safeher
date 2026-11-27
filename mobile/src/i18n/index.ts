import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../api/contract';
import am from './locales/am.json';
import en from './locales/en.json';
import om from './locales/om.json';
import ti from './locales/ti.json';

/**
 * English is the source text. am / om / ti are drafts until Track D gets them
 * checked by native speakers (docs/PHASES.md, D1); replace the files in place.
 */
export const LANGUAGES: Language[] = ['en', 'am', 'om', 'ti'];

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    am: { translation: am },
    om: { translation: om },
    ti: { translation: ti },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
