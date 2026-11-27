import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SOS } from '../sos/SOS';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { Button, ErrorText } from './ui';

export const SOS_HOLD_MS = 3000;

/**
 * Hold for 3 seconds to trigger an SOS. Releasing early does nothing.
 * Once triggered, this turns into the PIN panel (cancel during the 5-second
 * window, then "I'm safe"). No sound or vibration anywhere.
 */
export function SosButton({ compact = false }: { compact?: boolean }) {
  const sos = useAppStore((s) => s.sos);
  if (sos.state !== 'idle') {
    return <SosPanel />;
  }
  return <HoldButton compact={compact} />;
}

function HoldButton({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const progress = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => () => anim.current?.stop(), []);

  const onPressIn = () => {
    setHolding(true);
    anim.current = Animated.timing(progress, {
      toValue: 1,
      duration: SOS_HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.current.start(({ finished }) => {
      if (finished) {
        setHolding(false);
        progress.setValue(0);
        SOS.trigger('button').catch(() => {});
      }
    });
  };

  const onPressOut = () => {
    anim.current?.stop();
    setHolding(false);
    Animated.timing(progress, {
      toValue: 0,
      duration: 150,
      useNativeDriver: false,
    }).start();
  };

  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Pressable
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={t('home.sosTitle')}
      accessibilityHint={t('home.sosHint')}
      testID="sos-hold-button"
      className={`overflow-hidden rounded-3xl border border-line ${
        holding ? 'bg-sos' : 'bg-sos-soft'
      } ${compact ? 'p-4' : 'p-5'}`}
    >
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, opacity: 0.35 }}
        className="bg-white"
      />
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className={`text-lg font-bold ${holding ? 'text-white' : 'text-sos'}`}>
            {holding ? t('home.sosHolding') : t('home.sosTitle')}
          </Text>
          {!compact ? (
            <Text className={`mt-1 text-xs leading-4 ${holding ? 'text-white' : 'text-ink-muted'}`}>
              {t('home.sosHint')}
            </Text>
          ) : null}
        </View>
        <View
          className={`items-center justify-center rounded-full ${
            holding ? 'bg-white/25' : 'bg-sos'
          } ${compact ? 'h-12 w-12' : 'h-16 w-16'}`}
        >
          <Text className="text-sm font-extrabold text-white">SOS</Text>
        </View>
      </View>
    </Pressable>
  );
}

function SosPanel() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const sos = useAppStore((s) => s.sos);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const counting = sos.state === 'countdown';

  const submit = async () => {
    setBusy(true);
    setError(null);
    const ok = counting ? await SOS.cancel(pin) : await SOS.imSafe(pin);
    setBusy(false);
    setPin('');
    if (!ok) {
      setError(t('home.wrongPin'));
    }
  };

  return (
    <View className="rounded-3xl border border-sos bg-sos-soft p-5" testID="sos-panel">
      <Text className="text-base font-bold text-sos">
        {counting ? t('home.sosCountdown', { s: sos.secondsLeft }) : t('home.sosActive')}
      </Text>
      {!SOS.isNative ? (
        <Text className="mt-1 text-xs text-ink-muted">{t('home.sosStub')}</Text>
      ) : null}
      <View className="mt-4 flex-row items-center">
        <TextInput
          value={pin}
          onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))}
          placeholder={t('home.pinPlaceholder')}
          placeholderTextColor={colors.inkMuted}
          accessibilityLabel={t('home.pinPlaceholder')}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          className="mr-3 flex-1 rounded-2xl border border-line bg-surface px-4 py-3 text-base text-ink"
        />
        <Button
          label={counting ? t('home.cancelSos') : t('home.imSafe')}
          onPress={submit}
          loading={busy}
          disabled={pin.length < 4}
          variant={counting ? 'danger' : 'primary'}
        />
      </View>
      <ErrorText text={error} />
    </View>
  );
}
