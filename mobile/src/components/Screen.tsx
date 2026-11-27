import React from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { QuickExit } from './QuickExit';

/**
 * Every screen uses this wrapper, so the Quick exit button is always in the same place.
 * The app draws edge-to-edge, so the keyboard is handled with padding (adjustResize
 * does not apply).
 */
export function Screen({
  title,
  subtitle,
  children,
  showBack = true,
  onBack,
  scroll = true,
  footer,
  header,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  showBack?: boolean;
  /** Overrides the back button (e.g. previous step of a wizard). */
  onBack?: () => void;
  scroll?: boolean;
  footer?: React.ReactNode;
  /** Shown under the title, above the scrolling content (e.g. a progress bar). */
  header?: React.ReactNode;
}) {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const canGoBack = showBack && (onBack !== undefined || navigation.canGoBack());

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <View className="flex-row items-center justify-between px-5 pb-3 pt-2">
          <View className="flex-1 flex-row items-center pr-3">
            {canGoBack ? (
              <Pressable
                onPress={onBack ?? (() => navigation.goBack())}
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                hitSlop={12}
                className="-ml-1 mr-2 h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
              >
                <Icon as={ChevronLeft} size={26} />
              </Pressable>
            ) : null}
            <View className="flex-1">
              {title ? (
                <Text
                  accessibilityRole="header"
                  className="text-[22px] font-bold leading-7 tracking-tight text-ink"
                  numberOfLines={2}
                >
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text className="mt-0.5 text-xs leading-4 text-ink-muted" numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
          <QuickExit />
        </View>
        {header ? <View className="px-5">{header}</View> : null}
        {scroll ? (
          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={{ paddingTop: 4, paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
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
