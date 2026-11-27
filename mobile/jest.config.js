module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/__tests__/styleMock.js',
  },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/__tests__/styleMock.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@maplibre|nativewind|react-native-css-interop)/)',
  ],
};
