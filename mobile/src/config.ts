declare const process: { env?: Record<string, string | undefined> } | undefined;

/**
 * SafeHer Mobile Configuration
 * Values are inlined at build time from mobile/.env by babel.config.js.
 * For a real Android phone over USB: run `adb reverse tcp:3000 tcp:3000` and set
 * API_BASE_URL=http://localhost:3000 in mobile/.env, or use your laptop's Wi-Fi IP.
 * Set USE_MOCK_API=false once the Track C endpoints exist.
 */
const rawBaseUrl =
  (typeof process !== 'undefined' &&
    process?.env &&
    (process.env.SAFEHER_API_BASE_URL || process.env.API_BASE_URL)) ||
  'http://10.0.2.2:3000';

const rawUseMock =
  (typeof process !== 'undefined' &&
    process?.env &&
    (process.env.SAFEHER_USE_MOCK_API || process.env.USE_MOCK_API)) ||
  'true';

export const APP_CONFIG = {
  apiBaseUrl: rawBaseUrl.replace(/\/+$/, ''),
  useMockApi: rawUseMock.toLowerCase() !== 'false',
  requestTimeoutMs: 15000,
  /** Default map centre: Addis Ababa (Meskel Square). */
  defaultLocation: { lat: 9.0108, lng: 38.7613 },
  mapStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
} as const;
