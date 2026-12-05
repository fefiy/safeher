import { useColorScheme } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { DARK_COLORS, LIGHT_COLORS, THEME_VARS } from './colors';

export function useTheme() {
  const system = useColorScheme();
  const mode = useAppStore((s) => s.settings.themeMode);
  const scheme: 'light' | 'dark' = mode === 'auto' ? (system === 'dark' ? 'dark' : 'light') : mode;
  return {
    scheme,
    colors: scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS,
    vars: THEME_VARS[scheme],
  };
}
