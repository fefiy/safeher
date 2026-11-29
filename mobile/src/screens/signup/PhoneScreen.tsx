import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../../api/client';
import { Icon } from '../../components/Icon';
import { Screen } from '../../components/Screen';
import { Button, StepProgress, TextField } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { normalizeEthiopianPhone } from '../../utils/validation';
import { SIGNUP_STEPS } from './LanguageScreen';

export function PhoneScreen({ navigation }: SignupScreenProps<'Phone'>) {
  const { t } = useTranslation();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const finishSignup = useAppStore((s) => s.finishSignup);
  const [value, setValue] = useState(signup.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid = normalizeEthiopianPhone(value) !== null;

  const submit = async () => {
    const phone = normalizeEthiopianPhone(value);
    if (!phone) {
      setError(t('signup.phoneInvalid'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api.sendOtp({ phone, language: signup.language });
      updateSignup({ phone, otpRejected: false, step: 'Otp' });
      navigation.navigate('Otp');
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('signup.phoneTitle')}
      header={<StepProgress step={5} total={SIGNUP_STEPS} label={t('signup.step', { n: 5 })} />}
      footer={
        <>
          <Button label={t('common.continue')} onPress={submit} loading={busy} disabled={!valid} />
          <Button
            variant="ghost"
            label={t('common.skipForNow')}
            onPress={() => finishSignup()}
            disabled={busy}
          />
        </>
      }
    >
      <TextField
        label={t('signup.phoneLabel')}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        placeholder="0911 234 567"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        error={error}
        onSubmitEditing={submit}
        returnKeyType="next"
        autoFocus
      />
      <View className="flex-row items-start rounded-2xl bg-surface-muted p-3">
        <View className="mr-2 mt-0.5">
          <Icon as={Lock} size={14} color="inkMuted" />
        </View>
        <Text className="flex-1 text-xs leading-4 text-ink-muted">{t('signup.phoneSubtitle')}</Text>
      </View>
    </Screen>
  );
}
