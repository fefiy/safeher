import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, TextInput, View } from 'react-native';
import { ShieldCheck, Siren } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { SOS } from '../sos/SOS';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { Icon } from './Icon';
import { Button, ErrorText } from './ui';

export const SOS_HOLD_MS = 3000;

/**
 * Hold for 3 seconds to trigger an SOS. Releasing early does nothing, so a pocket tap
 * can't start one. Once triggered, this turns into the PIN panel (cancel during the
 * 5-second window, then "I'm safe"). No sound or vibration anywhere.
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
  const [secondsLeft, setSecondsLeft] = useState(3);
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const id = progress.addListener(({ value }) => setSecondsLeft(Math.max(1, Math.ceil(3 - value * 3))));
    return () => {
      progress.removeListener(id);
      anim.current?.stop();
    };
  }, [progress]);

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
    Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: false }).start();
  };

  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const size = compact ? 56 : 72;

  return (
    <Pressable
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={t('home.sosTitle')}
      accessibilityHint={t('home.sosHint')}
      testID="sos-hold-button"
      className={`overflow-hidden rounded-[28px] ${holding ? 'bg-sos' : 'bg-sos-soft'} ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      {/* Fills left → right while held, so she can see exactly how long is left. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, opacity: 0.25 }}
        className="bg-white"
      />
      <View className="flex-row items-center">
        <View
          style={{ width: size, height: size, borderRadius: size / 2 }}
          className={`items-center justify-center ${holding ? 'bg-white/25' : 'bg-sos'}`}
        >
          {holding ? (
            <Text className="text-3xl font-extrabold text-white">{secondsLeft}</Text>
          ) : (
            <>
              <Icon as={Siren} size={compact ? 20 : 24} color="#FFFFFF" />
              <Text className="mt-0.5 text-[11px] font-extrabold tracking-widest text-white">SOS</Text>
            </>
          )}
        </View>
        <View className="ml-4 flex-1">
          <Text className={`text-lg font-bold ${holding ? 'text-white' : 'text-sos'}`}>
            {holding ? t('home.sosHolding') : t('home.sosTitle')}
          </Text>
          {!compact || holding ? (
            <Text className={`mt-1 text-xs leading-4 ${holding ? 'text-white' : 'text-ink-muted'}`}>
              {t('home.sosHint')}
            </Text>
          ) : null}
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
    <View className="rounded-[28px] border-2 border-sos bg-sos-soft p-5" testID="sos-panel" accessibilityLiveRegion="polite">
      <View className="flex-row items-center">
        <View className="mr-3 h-12 w-12 items-center justify-center rounded-full bg-sos">
          {counting && sos.state === 'countdown' ? (
            <Text className="text-xl font-extrabold text-white">{sos.secondsLeft}</Text>
          ) : (
            <Icon as={Siren} size={22} color="#FFFFFF" />
          )}
        </View>
        <Text className="flex-1 text-base font-bold leading-5 text-sos">
          {counting ? t('home.sosCountdown', { s: sos.state === 'countdown' ? sos.secondsLeft : 0 }) : t('home.sosActive')}
        </Text>
      </View>
      {!SOS.isNative ? <Text className="mt-2 text-xs text-ink-muted">{t('home.sosStub')}</Text> : null}
      <View className="mt-4 flex-row items-center">
        <TextInput
          value={pin}
          onChangeText={(v) => {
            setPin(v.replace(/\D/g, '').slice(0, 6));
            setError(null);
          }}
          placeholder={t('home.pinPlaceholder')}
          placeholderTextColor={colors.inkMuted}
          accessibilityLabel={t('home.pinPlaceholder')}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          onSubmitEditing={submit}
          className="mr-3 min-h-[52px] flex-1 rounded-2xl border-2 border-line bg-surface px-4 text-center text-lg tracking-[8px] text-ink"
        />
        <Button
          label={counting ? t('home.cancelSos') : t('home.imSafe')}
          icon={counting ? undefined : ShieldCheck}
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
