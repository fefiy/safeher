import React from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../theme/useTheme';
import type { ThemeColors } from '../theme/colors';

/** Lucide icon in a theme color. Decorative by default (hidden from screen readers). */
export function Icon({
  as: Glyph,
  size = 20,
  color = 'ink',
  strokeWidth = 2,
}: {
  as: LucideIcon;
  size?: number;
  /** A theme color name, or a fixed hex color (e.g. white on a red button). */
  color?: keyof ThemeColors | `#${string}`;
  strokeWidth?: number;
}) {
  const { colors } = useTheme();
  return (
    <Glyph
      size={size}
      color={color.startsWith('#') ? color : colors[color as keyof ThemeColors]}
      strokeWidth={strokeWidth}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
