/* eslint-env jest */
/**
 * Mocks for native modules that do not exist under Jest.
 */
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('react-native-encrypted-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
      setItem: jest.fn(async (k, v) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async (k) => {
        store.delete(k);
      }),
      clear: jest.fn(async () => {
        store.clear();
      }),
      __store: store,
    },
  };
});

jest.mock('react-native-permissions', () => {
  const RESULTS = { GRANTED: 'granted', DENIED: 'denied', BLOCKED: 'blocked', LIMITED: 'limited', UNAVAILABLE: 'unavailable' };
  const ANDROID = new Proxy({}, { get: (_t, k) => `android.permission.${String(k)}` });
  return {
    RESULTS,
    PERMISSIONS: { ANDROID, IOS: {} },
    check: jest.fn(async () => RESULTS.DENIED),
    request: jest.fn(async () => RESULTS.GRANTED),
    openSettings: jest.fn(async () => {}),
  };
});

jest.mock('react-native-geolocation-service', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: jest.fn((ok) => ok({ coords: { latitude: 9.01, longitude: 38.76 } })),
  },
}));

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(async () => ({ assets: [] })),
}));

jest.mock('react-native-nitro-sound', () => ({
  __esModule: true,
  default: {
    startRecorder: jest.fn(async () => 'file:///cache/voice.m4a'),
    stopRecorder: jest.fn(async () => 'file:///cache/voice.m4a'),
  },
}));

jest.mock('@maplibre/maplibre-react-native', () => {
  const Stub = ({ children }) => children ?? null;
  return {
    Map: Stub,
    Camera: require('react').forwardRef(() => null),
    Marker: Stub,
    UserLocation: () => null,
  };
});
