import { NativeEventEmitter, NativeModules } from 'react-native';
import type { AlertTrigger } from '../api/contract';
import type { StoredContact } from '../storage/secure';

/**
 * TypeScript wrapper for the Kotlin SosModule (Track B).
 *
 * Until Track B lands, NativeModules.SosModule is missing and this file runs a
 * silent in-memory stub so the screens can be built and tested. The stub never
 * sends SMS, places calls or records audio.
 */
export type SosEvent =
  | { type: 'countdown'; secondsLeft: number }
  | { type: 'started'; trigger: AlertTrigger }
  | { type: 'cancelled' }
  | { type: 'safe' }
  | { type: 'error'; code: string };

export interface SosConfig {
  userId: string;
  apiBaseUrl: string;
  authToken: string;
  pin: string;
  testContactPhone: string | null;
  /** SMS texts in her language. `{link}` is replaced by a Google Maps link. */
  smsAlert?: string;
  smsAlertNoLocation?: string;
  smsSafe?: string;
  /** Second SOS text with the live-tracking page; `{link}` is replaced. */
  smsTracking?: string;
}

export type SosNativeState = 'idle' | 'countdown' | 'active';

/** B3 voice code word. */
export interface VoiceStatus {
  /** False when the build has no sherpa-onnx files (`npm run voice:fetch`) or no native module. */
  available: boolean;
  enrolled: boolean;
  enabled: boolean;
  samplesNeeded: number;
}

export type VoiceFailReason =
  | 'no_mic'
  | 'no_speech'
  | 'too_short'
  | 'too_long'
  | 'not_enough'
  | 'inconsistent'
  | 'voice_unreadable'
  | 'not_enrolled';

export type VoiceRecordResult = { ok: true; count: number } | { ok: false; reason: VoiceFailReason };
export type VoiceFinishResult = { ok: true } | { ok: false; reason: VoiceFailReason };
export type VoiceTestResult =
  | {
      ok: true;
      match: boolean;
      wordMatch: boolean;
      voiceMatch: boolean;
      wordDistance: number;
      wordThreshold: number;
      voiceScore: number;
      voiceThreshold: number;
    }
  | { ok: false; reason: VoiceFailReason };

interface NativeSosModule {
  start(config: SosConfig): Promise<void>;
  setContacts(contacts: StoredContact[]): Promise<void>;
  trigger(trigger: AlertTrigger): Promise<void>;
  cancel(pin: string): Promise<boolean>;
  imSafe(pin: string): Promise<boolean>;
  setVoiceTriggerEnabled(enabled: boolean): Promise<void>;
  enrollCodeWord(): Promise<boolean>;
  getState(): Promise<SosNativeState>;
  reset(): Promise<void>;
  testSms(number: string): Promise<boolean>;
  canSendSms(): Promise<boolean>;
  sendSmsBatch(messages: Array<{ phone: string; text: string }>): Promise<string[]>;
  testCall(number: string): Promise<boolean>;
  openBatterySettings(): Promise<boolean>;
  isIgnoringBatteryOptimizations(): Promise<boolean>;
  voiceStatus(): Promise<VoiceStatus>;
  voiceEnrollStart(): Promise<void>;
  voiceEnrollRecord(): Promise<VoiceRecordResult>;
  voiceEnrollFinish(): Promise<VoiceFinishResult>;
  voiceEnrollCancel(): Promise<void>;
  voiceTest(): Promise<VoiceTestResult>;
  voiceDelete(): Promise<void>;
}

const native: NativeSosModule | undefined = NativeModules.SosModule;

type Listener = (e: SosEvent) => void;
const listeners = new Set<Listener>();
const emit = (e: SosEvent) => listeners.forEach((l) => l(e));

if (native) {
  const emitter = new NativeEventEmitter(NativeModules.SosModule);
  emitter.addListener('SafeHerSos', (e) => emit(e as unknown as SosEvent));
}

// ---- Stub state (used only when the native module is missing) ----
let stubPin = '';
let stubTimer: ReturnType<typeof setInterval> | null = null;
let stubActive = false;

function stubClearTimer() {
  if (stubTimer) {
    clearInterval(stubTimer);
    stubTimer = null;
  }
}

const stub: NativeSosModule = {
  async start(config) {
    stubPin = config.pin;
  },
  async setContacts() {},
  async trigger(trigger) {
    if (stubActive || stubTimer) {
      return;
    }
    let left = 5;
    emit({ type: 'countdown', secondsLeft: left });
    stubTimer = setInterval(() => {
      left -= 1;
      if (left > 0) {
        emit({ type: 'countdown', secondsLeft: left });
        return;
      }
      stubClearTimer();
      stubActive = true;
      emit({ type: 'started', trigger });
    }, 1000);
  },
  async cancel(pin) {
    if (pin !== stubPin) {
      return false;
    }
    stubClearTimer();
    stubActive = false;
    emit({ type: 'cancelled' });
    return true;
  },
  async imSafe(pin) {
    if (pin !== stubPin) {
      return false;
    }
    stubClearTimer();
    stubActive = false;
    emit({ type: 'safe' });
    return true;
  },
  async setVoiceTriggerEnabled() {},
  async enrollCodeWord() {
    return false;
  },
  async getState() {
    return stubActive ? 'active' : stubTimer ? 'countdown' : 'idle';
  },
  async reset() {
    stubClearTimer();
    stubActive = false;
    stubPin = '';
  },
  async testSms() {
    return false;
  },
  async canSendSms() {
    return false;
  },
  async sendSmsBatch(messages) {
    return messages.map((m) => m.phone);
  },
  async testCall() {
    return false;
  },
  async openBatterySettings() {
    return false;
  },
  async isIgnoringBatteryOptimizations() {
    return true;
  },
  async voiceStatus() {
    return { available: false, enrolled: false, enabled: false, samplesNeeded: 5 };
  },
  async voiceEnrollStart() {},
  async voiceEnrollRecord() {
    return { ok: false, reason: 'no_mic' } as const;
  },
  async voiceEnrollFinish() {
    return { ok: false, reason: 'not_enough' } as const;
  },
  async voiceEnrollCancel() {},
  async voiceTest() {
    return { ok: false, reason: 'not_enrolled' } as const;
  },
  async voiceDelete() {},
};

const impl = native ?? stub;

export const SOS = {
  /** True once Track B's Kotlin module is in the build. */
  isNative: Boolean(native),
  async start(config: SosConfig) {
    await impl.start(config);
    // Reopening the app during an alert: show the "I'm safe" panel again.
    if ((await impl.getState()) === 'active') {
      emit({ type: 'started', trigger: 'button' });
    }
  },
  setContacts: (contacts: StoredContact[]) => impl.setContacts(contacts),
  trigger: (trigger: AlertTrigger = 'button') => impl.trigger(trigger),
  cancel: (pin: string) => impl.cancel(pin),
  imSafe: (pin: string) => impl.imSafe(pin),
  setVoiceTriggerEnabled: (enabled: boolean) => impl.setVoiceTriggerEnabled(enabled),
  enrollCodeWord: () => impl.enrollCodeWord(),
  /** "Delete everything": stops the service and wipes its config. */
  reset: () => impl.reset(),
  /** B1 test: silent SMS / silent call to a practice number (never 991). */
  testSms: (number: string) => impl.testSms(number),
  testCall: (number: string) => impl.testCall(number),
  /** True when the phone can text from her SIM (SMS permission given). */
  canSendSms: () => impl.canSendSms().catch(() => false),
  /**
   * Texts each number silently from her SIM. Resolves with the numbers that could not
   * be sent (no airtime, no signal), for the server to send through AfroMessage.
   */
  sendSmsBatch: (messages: Array<{ phone: string; text: string }>) =>
    impl.sendSmsBatch(messages).catch(() => messages.map((m) => m.phone)),
  openBatterySettings: () => impl.openBatterySettings(),
  isIgnoringBatteryOptimizations: () => impl.isIgnoringBatteryOptimizations(),
  voice: {
    status: () => impl.voiceStatus(),
    enrollStart: () => impl.voiceEnrollStart(),
    enrollRecord: () => impl.voiceEnrollRecord(),
    enrollFinish: () => impl.voiceEnrollFinish(),
    enrollCancel: () => impl.voiceEnrollCancel(),
    test: () => impl.voiceTest(),
    remove: () => impl.voiceDelete(),
  },
  addListener(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
