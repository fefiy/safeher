import './global.css';
import './src/i18n';
import React, { useEffect } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { navigationRef, useAutoLock } from './src/navigation/autoLock';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useAppStore } from './src/store/useAppStore';
import { useTheme } from './src/theme/useTheme';

export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const hydrate = useAppStore((s) => s.hydrate);
  const { scheme, colors, vars } = useTheme();
  useAutoLock();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.canvas,
      card: colors.surface,
      text: colors.ink,
      border: colors.line,
      primary: colors.brand,
    },
  };

  return (
    <SafeAreaProvider>
      <View style={[vars, { flex: 1, backgroundColor: colors.canvas }]}>
        <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
        {/* Reads encrypted storage once (fast); nothing is shown until then, to avoid a flash of signup. */}
        {hydrated ? (
          <NavigationContainer ref={navigationRef} theme={navTheme}>
            <RootNavigator />
          </NavigationContainer>
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}
