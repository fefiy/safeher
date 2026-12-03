const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { withNativeWind } = require('nativewind/metro');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * web/lib is watched so the app can import the shared API contract
 * (web/lib/contract.ts) instead of keeping a second copy.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const sharedLib = path.resolve(__dirname, '../web/lib');

const config = mergeConfig(getDefaultConfig(__dirname), {
  watchFolders: [sharedLib],
  resolver: {
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
  },
});

module.exports = withNativeWind(config, { input: './global.css' });
