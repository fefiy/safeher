module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/__tests__/styleMock.js',
    '^lucide-react-native$': '<rootDir>/__tests__/lucideMock.js',
  },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/__tests__/styleMock.js', '<rootDir>/__tests__/lucideMock.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@maplibre|nativewind|react-native-css-interop|lucide-react-native|react-native-svg)/)',
  ],
};
