import EncryptedStorage from 'react-native-encrypted-storage';
import type { Language } from '../api/contract';

/**
 * Everything SafeHer keeps on the phone, encrypted (Android Keystore via
 * react-native-encrypted-storage). Reports, case codes, chats and recordings
 * are never stored here — only what the app needs to open and to send an SOS.
 */
export interface StoredContact {
  name: string;
  phone: string;
  order: 1 | 2 | 3;
}

export interface StoredSession {
  userId: string;
  token: string;
  phone: string;
  language: Language;
  /** Used only to cancel an SOS or confirm "I'm safe". Never sent anywhere after signup. */
  pin: string;
  contacts: StoredContact[];
}

export interface StoredSettings {
  language: Language;
  themeMode: 'auto' | 'light' | 'dark';
  voiceTriggerEnabled: boolean;
  /** When set, SOS alerts go only to this number (demo / rehearsal mode). */
  testContactPhone: string | null;
}

const KEYS = {
  session: 'safeher.session',
  settings: 'safeher.settings',
} as const;

export const DEFAULT_SETTINGS: StoredSettings = {
  language: 'en',
  themeMode: 'auto',
  voiceTriggerEnabled: false,
  testContactPhone: null,
};

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await EncryptedStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export const secureStore = {
  loadSession: () => readJson<StoredSession>(KEYS.session),
  saveSession: (s: StoredSession) => EncryptedStorage.setItem(KEYS.session, JSON.stringify(s)),
  async loadSettings(): Promise<StoredSettings> {
    return { ...DEFAULT_SETTINGS, ...(await readJson<Partial<StoredSettings>>(KEYS.settings)) };
  },
  saveSettings: (s: StoredSettings) => EncryptedStorage.setItem(KEYS.settings, JSON.stringify(s)),
  /** "Delete everything": removes every SafeHer value from the phone. */
  wipeAll: () => EncryptedStorage.clear(),
};
