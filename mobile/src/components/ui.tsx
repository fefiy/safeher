import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '../theme/useTheme';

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

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  small = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      className={`items-center justify-center rounded-2xl ${small ? 'px-3 py-2' : 'px-5 py-3.5'} ${
        BUTTON_BG[variant]
      } ${inactive ? 'opacity-50' : 'active:opacity-80'}`}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.brandFg : colors.ink}
        />
      ) : (
        <Text className={`${small ? 'text-xs' : 'text-sm'} font-semibold ${BUTTON_TEXT[variant]}`}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  hint,
  ...props
}: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const { colors } = useTheme();
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-xs font-semibold text-ink-muted">{label}</Text>
      <TextInput
        placeholderTextColor={colors.inkMuted}
        accessibilityLabel={label}
        className={`rounded-2xl border bg-surface px-4 py-3 text-base text-ink ${
          error ? 'border-sos' : 'border-line'
        }`}
        {...props}
      />
      {hint && !error ? <Text className="mt-1 text-xs text-ink-muted">{hint}</Text> : null}
      {error ? <ErrorText text={error} /> : null}
    </View>
  );
}

export function ErrorText({ text }: { text?: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <Text accessibilityRole="alert" className="mt-1 text-xs font-medium text-sos">
      {text}
    </Text>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`mb-2 mr-2 rounded-full border px-4 py-2 ${
        selected ? 'border-brand bg-brand' : 'border-line bg-surface'
      }`}
    >
      <Text className={`text-xs font-semibold ${selected ? 'text-brand-fg' : 'text-ink'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <View className={`rounded-3xl border border-line bg-surface p-4 ${className}`}>{children}</View>;
}

export function SectionLabel({ text }: { text: string }) {
  return (
    <Text className="mb-2 mt-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
      {text}
    </Text>
  );
}
