import './global.css';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme as useSystemColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { APP_CONFIG } from './src/config';
import { DARK_COLORS, LIGHT_COLORS, THEME_VARS } from './src/theme/colors';

type ThemeMode = 'auto' | 'light' | 'dark';

type ConnectionState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; timestamp: string; version: string }
  | { status: 'error'; message: string };

const FEATURE_CARDS = [
  {
    id: 'report',
    title: 'Report Safely',
    subtitle: 'Anonymous text or voice report',
    badge: 'M1',
    bgClass: 'bg-brand-soft',
    accentClass: 'text-brand',
  },
  {
    id: 'guide',
    title: 'Help Guide',
    subtitle: 'Calm AI support in 4 languages',
    badge: 'M2',
    bgClass: 'bg-lavender-soft',
    accentClass: 'text-lavender',
  },
  {
    id: 'map',
    title: 'Services Map',
    subtitle: 'Health, legal, shelter & police',
    badge: 'M3',
    bgClass: 'bg-mint-soft',
    accentClass: 'text-mint',
  },
  {
    id: 'rights',
    title: 'Your Rights',
    subtitle: 'Ethiopian law & ask a lawyer',
    badge: 'M7',
    bgClass: 'bg-peach-soft',
    accentClass: 'text-peach',
  },
] as const;

export default function App() {
  const systemScheme = useSystemColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('auto');
  const [connection, setConnection] = useState<ConnectionState>({ status: 'idle' });
  const [sosHolding, setSosHolding] = useState(false);

  const resolvedScheme: 'light' | 'dark' =
    themeMode === 'auto' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
  const palette = resolvedScheme === 'dark' ? DARK_COLORS : LIGHT_COLORS;

  async function testApiConnection() {
    setConnection({ status: 'loading' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_CONFIG.requestTimeoutMs);

    try {
      const response = await fetch(`${APP_CONFIG.apiBaseUrl}/api/health`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        ok?: boolean;
        version?: string;
        timestamp?: string;
      };
      if (!data.ok) {
        throw new Error('Unexpected health response');
      }
      setConnection({
        status: 'ok',
        version: data.version ?? '0.1.0',
        timestamp: data.timestamp ?? new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error';
      setConnection({ status: 'error', message });
    } finally {
      clearTimeout(timer);
    }
  }

  return (
    <SafeAreaProvider>
      <View style={THEME_VARS[resolvedScheme]} className="flex-1 bg-canvas">
        <StatusBar
          barStyle={resolvedScheme === 'dark' ? 'light-content' : 'dark-content'}
        />
        <SafeAreaView className="flex-1">
          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Header + Quick Exit */}
            <View className="mb-5 flex-row items-center justify-between">
              <View>
                <Text className="text-2xl font-bold tracking-tight text-ink">SafeHer</Text>
                <Text className="mt-0.5 text-xs text-ink-muted">
                  Confidential support, always with you
                </Text>
              </View>

              <Pressable
                onPress={() => BackHandler.exitApp()}
                accessibilityRole="button"
                accessibilityLabel="Quick exit app"
                className="rounded-full border border-line bg-surface-muted px-4 py-2 active:opacity-80"
              >
                <Text className="text-xs font-semibold text-ink">Quick Exit</Text>
              </Pressable>
            </View>

            {/* Theme Switcher (Light / Dark / Auto) */}
            <View className="mb-5 flex-row items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
              <Text className="text-xs font-medium text-ink-muted">Appearance</Text>
              <View className="flex-row gap-1.5 rounded-full bg-surface-muted p-1">
                {(['light', 'dark', 'auto'] as const).map((mode) => {
                  const active = themeMode === mode;
                  const label = mode === 'light' ? 'Light' : mode === 'dark' ? 'Dark' : 'Auto';
                  return (
                    <Pressable
                      key={mode}
                      onPress={() => setThemeMode(mode)}
                      className={`rounded-full px-3 py-1 ${
                        active ? 'bg-brand' : 'bg-transparent'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-brand-fg' : 'text-ink-muted'
                        }`}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Pastel SOS Card */}
            <Pressable
              onPressIn={() => setSosHolding(true)}
              onPressOut={() => setSosHolding(false)}
              accessibilityRole="button"
              accessibilityLabel="Emergency SOS button"
              className={`mb-5 rounded-3xl border border-line p-5 ${
                sosHolding ? 'bg-sos' : 'bg-sos-soft'
              }`}
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-1 pr-3">
                  <Text
                    className={`text-lg font-bold ${sosHolding ? 'text-white' : 'text-sos'}`}
                  >
                    {sosHolding ? 'Holding SOS...' : 'Silent SOS'}
                  </Text>
                  <Text
                    className={`mt-1 text-xs leading-4 ${
                      sosHolding ? 'text-white' : 'text-ink-muted'
                    }`}
                  >
                    Hold 3 seconds or press Power 3x to alert trusted contacts silently.
                  </Text>
                </View>
                <View
                  className={`h-14 w-14 items-center justify-center rounded-full ${
                    sosHolding ? 'bg-white/25' : 'bg-sos'
                  }`}
                >
                  <Text className="text-sm font-extrabold text-white">SOS</Text>
                </View>
              </View>
            </Pressable>

            {/* Feature Grid */}
            <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Support Modules
            </Text>
            <View className="mb-5 flex-row flex-wrap justify-between gap-y-3">
              {FEATURE_CARDS.map((card) => (
                <View
                  key={card.id}
                  className="w-[48.5%] rounded-3xl border border-line bg-surface p-4"
                >
                  <View
                    className={`mb-3 self-start rounded-full px-2.5 py-1 ${card.bgClass}`}
                  >
                    <Text className={`text-[11px] font-bold ${card.accentClass}`}>
                      {card.badge}
                    </Text>
                  </View>
                  <Text className="text-sm font-semibold text-ink">{card.title}</Text>
                  <Text className="mt-1 text-xs leading-4 text-ink-muted">{card.subtitle}</Text>
                </View>
              ))}
            </View>

            {/* Check My Case Row */}
            <View className="mb-5 rounded-3xl border border-line bg-surface p-4">
              <Text className="text-sm font-semibold text-ink">Check My Case</Text>
              <Text className="mt-1 text-xs text-ink-muted">
                Enter a case code (e.g. SS-4821) or question code (Q-7315) in Track A.
              </Text>
            </View>

            {/* Phase 0 API Connectivity Card */}
            <View className="rounded-3xl border border-line bg-surface p-4">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-ink">API Connection (Phase 0)</Text>
                  <Text className="mt-0.5 text-xs text-ink-muted" numberOfLines={1}>
                    {APP_CONFIG.apiBaseUrl}/api/health
                  </Text>
                </View>
                <Pressable
                  onPress={testApiConnection}
                  disabled={connection.status === 'loading'}
                  className="rounded-2xl bg-brand px-4 py-2.5 active:opacity-85"
                >
                  {connection.status === 'loading' ? (
                    <ActivityIndicator size="small" color={palette.brandFg} />
                  ) : (
                    <Text className="text-xs font-semibold text-brand-fg">Test API</Text>
                  )}
                </Pressable>
              </View>

              {connection.status === 'ok' && (
                <View className="mt-3 rounded-2xl bg-mint-soft px-3 py-2">
                  <Text className="text-xs font-medium text-mint">
                    Connected (v{connection.version}) &middot; {connection.timestamp}
                  </Text>
                </View>
              )}

              {connection.status === 'error' && (
                <View className="mt-3 rounded-2xl bg-sos-soft px-3 py-2">
                  <Text className="text-xs font-medium text-sos">
                    Not reached: {connection.message}. Start web/ and check API_BASE_URL.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 32,
  },
});
