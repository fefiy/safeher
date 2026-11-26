declare const process: { env?: Record<string, string | undefined> } | undefined;

/**
 * SafeHer Mobile Configuration
 * Reads API_BASE_URL from environment or defaults to Android emulator host loopback.
 * For a real Android phone over USB: run `adb reverse tcp:3000 tcp:3000` and set
 * API_BASE_URL=http://localhost:3000 in mobile/.env, or use your laptop's Wi-Fi IP.
 */
const rawBaseUrl =
  (typeof process !== 'undefined' &&
    process?.env &&
    (process.env.SAFEHER_API_BASE_URL || process.env.API_BASE_URL)) ||
  'http://10.0.2.2:3000';

export const APP_CONFIG = {
  apiBaseUrl: rawBaseUrl.replace(/\/+$/, ''),
  requestTimeoutMs: 6000,
} as const;
