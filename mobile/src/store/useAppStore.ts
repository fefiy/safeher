import { create } from 'zustand';
import type { Language } from '../api/contract';
import { setAuthToken } from '../api/client';
import { APP_CONFIG } from '../config';
import i18n from '../i18n';
import { SOS, type SosEvent } from '../sos/SOS';
import {
  DEFAULT_SETTINGS,
  secureStore,
  type SignupStep,
  type StoredContact,
  type StoredSession,
  type StoredSettings,
  type StoredSignupDraft,
} from '../storage/secure';

export type SosStatus =
  | { state: 'idle' }
  | { state: 'countdown'; secondsLeft: number }
  | { state: 'active' };

/** Signup answers kept in encrypted draft storage until signup finishes. */
export interface SignupDraft extends StoredSignupDraft {
  code?: string;
  /** Set when the server rejected the SMS code, so the code screen shows an error. */
  otpRejected?: boolean;
}

interface AppState {
  hydrated: boolean;
  session: StoredSession | null;
  settings: StoredSettings;
  signup: SignupDraft;
  sos: SosStatus;

  hydrate(): Promise<void>;
  updateSignup(patch: Partial<SignupDraft>): void;
  finishSignup(): Promise<void>;
  resumeSetup(step?: SignupStep): Promise<void>;
  setContacts(contacts: StoredContact[]): Promise<void>;
  updateSettings(patch: Partial<StoredSettings>): Promise<void>;
  wipeEverything(): Promise<void>;
}

function startSos(session: StoredSession, settings: StoredSettings) {
  setAuthToken(session.token || null);
  if (!session.userId || !session.pin) {
    return;
  }
  SOS.start({
    userId: session.userId,
    apiBaseUrl: APP_CONFIG.apiBaseUrl,
    authToken: session.token,
    pin: session.pin,
    testContactPhone: settings.testContactPhone,
    smsAlert: i18n.t('sms.alert'),
    smsAlertNoLocation: i18n.t('sms.alertNoLocation'),
    smsSafe: i18n.t('sms.safe'),
    smsTracking: i18n.t('sms.tracking'),
  }).catch(() => {});
  SOS.setContacts(session.contacts).catch(() => {});
  SOS.setVoiceTriggerEnabled(settings.voiceTriggerEnabled).catch(() => {});
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  session: null,
  settings: DEFAULT_SETTINGS,
  signup: { language: DEFAULT_SETTINGS.language },
  sos: { state: 'idle' },

  async hydrate() {
    const [session, settings, draft] = await Promise.all([
      secureStore.loadSession(),
      secureStore.loadSettings(),
      secureStore.loadSignupDraft(),
    ]);
    const activeLanguage = session ? settings.language : (draft?.language ?? settings.language);
    await i18n.changeLanguage(activeLanguage);
    if (session) {
      startSos(session, settings);
    }
    const signup: SignupDraft = draft ?? { language: activeLanguage };
    set({ hydrated: true, session, settings, signup });
  },

  updateSignup(patch) {
    const next: SignupDraft = { ...get().signup, ...patch };
    set({ signup: next });
    const { code: _c, otpRejected: _o, ...persisted } = next;
    secureStore.saveSignupDraft(persisted).catch(() => {});
  },

  async finishSignup() {
    const { signup, settings } = get();
    const session: StoredSession = {
      userId: signup.userId ?? '',
      token: signup.token ?? '',
      phone: signup.phone ?? '',
      language: signup.language,
      pin: signup.pin ?? '',
      contacts: signup.contacts ?? [],
    };
    const nextSettings = { ...settings, language: signup.language };
    await secureStore.saveSession(session);
    await secureStore.saveSettings(nextSettings);
    await secureStore.clearSignupDraft();
    startSos(session, nextSettings);
    // Drop the draft (it holds the OTP code and PIN) as soon as it is saved.
    set({ session, settings: nextSettings, signup: { language: signup.language } });
  },

  async resumeSetup(step) {
    const { session, settings } = get();
    if (!session) {
      return;
    }
    const firstMissing: SignupStep =
      step ?? (!session.pin ? 'Pin' : !session.contacts.length ? 'Contacts' : 'Phone');
    const draft: StoredSignupDraft = {
      language: settings.language,
      step: firstMissing,
      phone: session.phone || undefined,
      userId: session.userId || undefined,
      token: session.token || undefined,
      pin: session.pin || undefined,
      contacts: session.contacts.length ? session.contacts : undefined,
    };
    await secureStore.saveSignupDraft(draft);
    set({ session: null, signup: draft });
  },

  async setContacts(contacts) {
    const session = get().session;
    if (!session) {
      return;
    }
    const next = { ...session, contacts };
    await secureStore.saveSession(next);
    await SOS.setContacts(contacts);
    set({ session: next });
  },

  async updateSettings(patch) {
    const next = { ...get().settings, ...patch };
    await secureStore.saveSettings(next);
    if (patch.language) {
      await i18n.changeLanguage(patch.language);
    }
    if (patch.voiceTriggerEnabled !== undefined) {
      await SOS.setVoiceTriggerEnabled(patch.voiceTriggerEnabled);
    }
    const session = get().session;
    // Restart so the service gets the new test number or the SMS texts in the new language.
    if (session && (patch.testContactPhone !== undefined || patch.language)) {
      startSos(session, next);
    }
    set({ settings: next });
  },

  async wipeEverything() {
    await SOS.reset().catch(() => {});
    await secureStore.wipeAll();
    setAuthToken(null);
    await i18n.changeLanguage(DEFAULT_SETTINGS.language);
    set({
      session: null,
      settings: DEFAULT_SETTINGS,
      signup: { language: DEFAULT_SETTINGS.language },
      sos: { state: 'idle' },
    });
  },
}));

function onSosEvent(e: SosEvent) {
  const setSos = (sos: SosStatus) => useAppStore.setState({ sos });
  switch (e.type) {
    case 'countdown':
      setSos({ state: 'countdown', secondsLeft: e.secondsLeft });
      break;
    case 'started':
      setSos({ state: 'active' });
      break;
    case 'cancelled':
    case 'safe':
    case 'error':
      setSos({ state: 'idle' });
      break;
  }
}

SOS.addListener(onSosEvent);
