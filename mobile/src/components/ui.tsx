import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { CircleAlert, Info, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '../theme/useTheme';
import type { ThemeColors } from '../theme/colors';
import { Icon } from './Icon';

export type TextInputRef = TextInputInstance;

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const BUTTON_BG: Record<ButtonVariant, string> = {
  primary: 'bg-brand',
  secondary: 'bg-surface-muted border border-line',
  danger: 'bg-sos',
  ghost: 'bg-transparent',
};
const BUTTON_TEXT: Record<ButtonVariant, string> = {
  primary: 'text-brand-fg',
  secondary: 'text-ink',
  danger: 'text-white',
  ghost: 'text-brand',
};
const BUTTON_ICON: Record<ButtonVariant, keyof ThemeColors | '#FFFFFF'> = {
  primary: 'brandFg',
  secondary: 'ink',
  danger: '#FFFFFF',
  ghost: 'brand',
};

/** Minimum touch target is 48 dp (44 for `small`). */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  small = false,
  icon,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  icon?: LucideIcon;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      className={`flex-row items-center justify-center rounded-2xl ${
        small ? 'min-h-[44px] px-3.5 py-2' : 'min-h-[52px] px-5 py-3.5'
      } ${BUTTON_BG[variant]} ${inactive ? 'opacity-50' : 'active:opacity-80'}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? colors.brandFg : colors.ink} />
      ) : (
        <>
          {icon ? (
            <View className="mr-2">
              <Icon as={icon} size={small ? 16 : 18} color={BUTTON_ICON[variant]} />
            </View>
          ) : null}
          <Text
            className={`${small ? 'text-xs' : 'text-[15px]'} font-semibold ${BUTTON_TEXT[variant]}`}
            numberOfLines={2}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
  /** React 19 passes `ref` as a normal prop to function components. */
  ref?: React.Ref<TextInputRef>;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-xs font-semibold text-ink-muted">{label}</Text>
      <TextInput
        placeholderTextColor={colors.inkMuted}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        selectionColor={colors.brand}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={`min-h-[52px] rounded-2xl border-2 bg-surface px-4 py-3 text-base text-ink ${
          error ? 'border-sos' : focused ? 'border-brand' : 'border-line'
        }`}
        {...props}
      />
      {hint && !error ? <Text className="mt-1.5 text-xs leading-4 text-ink-muted">{hint}</Text> : null}
      {error ? <ErrorText text={error} /> : null}
    </View>
  );
}

export function ErrorText({ text }: { text?: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <View className="mt-1.5 flex-row items-start" accessibilityRole="alert">
      <View className="mr-1.5 mt-px">
        <Icon as={CircleAlert} size={14} color="sos" />
      </View>
      <Text className="flex-1 text-xs font-medium leading-4 text-sos">{text}</Text>
    </View>
  );
}

/** A soft panel for errors or notes, with an optional action (e.g. Try again). */
export function Banner({
  text,
  tone = 'error',
  actionLabel,
  onAction,
}: {
  text: string;
  tone?: 'error' | 'info' | 'success';
  actionLabel?: string;
  onAction?: () => void;
}) {
  const bg = tone === 'error' ? 'bg-sos-soft' : tone === 'success' ? 'bg-mint-soft' : 'bg-lavender-soft';
  const fg = tone === 'error' ? 'text-sos' : tone === 'success' ? 'text-mint' : 'text-lavender';
  const ic: keyof ThemeColors = tone === 'error' ? 'sos' : tone === 'success' ? 'mint' : 'lavender';
  return (
    <View accessibilityRole="alert" className={`mb-3 flex-row items-center rounded-2xl px-4 py-3 ${bg}`}>
      <View className="mr-2.5">
        <Icon as={tone === 'error' ? CircleAlert : Info} size={18} color={ic} />
      </View>
      <Text className={`flex-1 text-sm leading-5 ${fg}`}>{text}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8} className="ml-3">
          <Text className={`text-sm font-bold ${fg}`}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: LucideIcon;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`mb-2 mr-2 min-h-[40px] flex-row items-center rounded-full border px-4 py-2 ${
        selected ? 'border-brand bg-brand' : 'border-line bg-surface active:bg-surface-muted'
      }`}
    >
      {icon ? (
        <View className="mr-1.5">
          <Icon as={icon} size={14} color={selected ? 'brandFg' : 'inkMuted'} />
        </View>
      ) : null}
      <Text className={`text-[13px] font-semibold ${selected ? 'text-brand-fg' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <View className={`rounded-3xl border border-line bg-surface p-4 ${className}`}>{children}</View>;
}

export function SectionLabel({ text }: { text: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-ink-muted"
    >
      {text}
    </Text>
  );
}

/** Thin progress bar for multi-step flows (signup, report). */
export function StepProgress({ step, total, label }: { step: number; total: number; label?: string }) {
  return (
    <View
      className="mb-5"
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: step, text: label }}
    >
      <View className="flex-row">
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-brand' : 'bg-surface-muted'} ${
              i < total - 1 ? 'mr-1.5' : ''
            }`}
          />
        ))}
      </View>
      {label ? <Text className="mt-2 text-xs font-medium text-ink-muted">{label}</Text> : null}
    </View>
  );
}

/** Option card used for single choices (language, consent). */
export function ChoiceCard({
  title,
  description,
  selected,
  onPress,
  icon,
}: {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  icon?: LucideIcon;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      className={`mb-3 flex-row items-center rounded-3xl border-2 px-4 py-4 ${
        selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface active:bg-surface-muted'
      }`}
    >
      {icon ? (
        <View
          className={`mr-3 h-10 w-10 items-center justify-center rounded-2xl ${
            selected ? 'bg-brand' : 'bg-surface-muted'
          }`}
        >
          <Icon as={icon} size={20} color={selected ? 'brandFg' : 'inkMuted'} />
        </View>
      ) : null}
      <View className="flex-1">
        <Text className="text-base font-semibold text-ink">{title}</Text>
        {description ? <Text className="mt-0.5 text-xs leading-4 text-ink-muted">{description}</Text> : null}
      </View>
      <View
        className={`ml-3 h-6 w-6 items-center justify-center rounded-full border-2 ${
          selected ? 'border-brand' : 'border-line'
        }`}
      >
        {selected ? <View className="h-3 w-3 rounded-full bg-brand" /> : null}
      </View>
    </Pressable>
  );
}
