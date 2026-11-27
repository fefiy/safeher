import React from 'react';
import { BackHandler, NativeModules, Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/** Closes SafeHer at once and removes it from recent apps (QuickExitModule.kt). */
export function quickExit() {
  const native: { exit?: () => void } | undefined = NativeModules.QuickExit;
  if (native?.exit) {
    native.exit();
  } else {
    BackHandler.exitApp();
  }
}

export function QuickExit() {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={quickExit}
      accessibilityRole="button"
      accessibilityLabel={t('common.quickExitLabel')}
      hitSlop={10}
      className="rounded-full border border-line bg-surface-muted px-4 py-2 active:opacity-70"
    >
      <Text className="text-xs font-bold text-ink">{`✕ ${t('common.quickExit')}`}</Text>
    </Pressable>
  );
}
