import { Platform } from 'react-native';
import {
  PERMISSIONS,
  RESULTS,
  check,
  openSettings,
  request,
  type Permission,
} from 'react-native-permissions';

export type PermissionGroup = 'location' | 'microphone' | 'sms' | 'phone';
export type GroupStatus = 'granted' | 'denied' | 'blocked';

const A = PERMISSIONS.ANDROID;

/**
 * Background location must be requested after foreground location on Android 10+,
 * and Android then sends her to settings to pick "Allow all the time".
 */
const GROUPS: Record<PermissionGroup, Permission[]> = {
  location: [A.ACCESS_FINE_LOCATION, A.ACCESS_BACKGROUND_LOCATION],
  microphone: [A.RECORD_AUDIO],
  sms: [A.SEND_SMS],
  // READ_PHONE_STATE lets the SOS service see when a call ends, to call the next contact.
  phone: [A.CALL_PHONE, A.READ_PHONE_STATE],
};

function toStatus(result: string): GroupStatus {
  if (result === RESULTS.GRANTED || result === RESULTS.LIMITED) {
    return 'granted';
  }
  if (result === RESULTS.BLOCKED) {
    return 'blocked';
  }
  return 'denied';
}

function worst(statuses: GroupStatus[]): GroupStatus {
  if (statuses.includes('blocked')) {
    return 'blocked';
  }
  if (statuses.includes('denied')) {
    return 'denied';
  }
  return 'granted';
}

export async function checkGroup(group: PermissionGroup): Promise<GroupStatus> {
  if (Platform.OS !== 'android') {
    return 'denied';
  }
  const results = await Promise.all(GROUPS[group].map((p) => check(p)));
  return worst(results.map(toStatus));
}

/** Requests one group in order (stops at the first refusal). */
export async function requestGroup(group: PermissionGroup): Promise<GroupStatus> {
  if (Platform.OS !== 'android') {
    return 'denied';
  }
  for (const p of GROUPS[group]) {
    const status = toStatus(await request(p));
    if (status !== 'granted') {
      return status;
    }
  }
  return 'granted';
}

/** Microphone only — used by the voice-note and help-guide buttons. */
export async function ensureMicrophone(): Promise<boolean> {
  return (await requestGroup('microphone')) === 'granted';
}

export async function ensureForegroundLocation(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  return toStatus(await request(A.ACCESS_FINE_LOCATION)) === 'granted';
}

export { openSettings };
