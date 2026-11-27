import React from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { QuickExit } from './QuickExit';

/**
 * Every screen uses this wrapper, so the Quick exit button is always on screen.
 */
export function Screen({
  title,
  subtitle,
  children,
  showBack = true,
  scroll = true,
  footer,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  showBack?: boolean;
  scroll?: boolean;
  footer?: React.ReactNode;
}) {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const canGoBack = showBack && navigation.canGoBack();

  const header = (
    <View className="mb-4 flex-row items-center justify-between px-5 pt-2">
      <View className="flex-1 flex-row items-center pr-3">
        {canGoBack ? (
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={12}
            className="mr-3 h-9 w-9 items-center justify-center rounded-full bg-surface-muted active:opacity-70"
          >
            <Text className="text-lg font-bold text-ink">‹</Text>
          </Pressable>
        ) : null}
        <View className="flex-1">
          {title ? (
            <Text accessibilityRole="header" className="text-xl font-bold tracking-tight text-ink">
              {title}
            </Text>
          ) : null}
          {subtitle ? <Text className="mt-0.5 text-xs text-ink-muted">{subtitle}</Text> : null}
        </View>
      </View>
      <QuickExit />
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView className="flex-1" behavior="height">
        {header}
        {scroll ? (
          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={{ paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View className="flex-1">{children}</View>
        )}
        {footer ? <View className="border-t border-line bg-canvas px-5 pb-3 pt-3">{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
