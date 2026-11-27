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
}

interface NativeSosModule {
  start(config: SosConfig): Promise<void>;
  setContacts(contacts: StoredContact[]): Promise<void>;
  trigger(trigger: AlertTrigger): Promise<void>;
  cancel(pin: string): Promise<boolean>;
  imSafe(pin: string): Promise<boolean>;
  setVoiceTriggerEnabled(enabled: boolean): Promise<void>;
  enrollCodeWord(): Promise<boolean>;
  isAvailable?(): boolean;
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
};

const impl = native ?? stub;

export const SOS = {
  /** True once Track B's Kotlin module is in the build. */
  isNative: Boolean(native),
  start: (config: SosConfig) => impl.start(config),
  setContacts: (contacts: StoredContact[]) => impl.setContacts(contacts),
  trigger: (trigger: AlertTrigger = 'button') => impl.trigger(trigger),
  cancel: (pin: string) => impl.cancel(pin),
  imSafe: (pin: string) => impl.imSafe(pin),
  setVoiceTriggerEnabled: (enabled: boolean) => impl.setVoiceTriggerEnabled(enabled),
  enrollCodeWord: () => impl.enrollCodeWord(),
  addListener(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
