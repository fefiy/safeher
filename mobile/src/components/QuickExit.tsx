import React from 'react';
import { BackHandler, NativeModules, Pressable, Text } from 'react-native';
import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';

/** Closes SafeHer at once and removes it from recent apps (QuickExitModule.kt). */
export function quickExit() {
  const native: { exit?: () => void } | undefined = NativeModules.QuickExit;
  if (native?.exit) {
    native.exit();
  } else {
    BackHandler.exitApp();
  }
}

/** Always top-right, same size and look on every screen, so it is found without thinking. */
export function QuickExit() {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={quickExit}
      accessibilityRole="button"
      accessibilityLabel={t('common.quickExitLabel')}
      hitSlop={12}
      testID="quick-exit"
      className="min-h-[40px] flex-row items-center rounded-full bg-ink px-3.5 py-2 active:opacity-70"
    >
      <Icon as={X} size={16} color="canvas" strokeWidth={2.5} />
      <Text className="ml-1 text-xs font-bold text-canvas">{t('common.quickExit')}</Text>
    </Pressable>
  );
}
