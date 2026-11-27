import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../../api/client';
import { Screen } from '../../components/Screen';
import { Button, TextField } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { normalizeEthiopianPhone } from '../../utils/validation';

export function PhoneScreen({ navigation }: SignupScreenProps<'Phone'>) {
  const { t } = useTranslation();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const [value, setValue] = useState(signup.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      updateSignup({ phone });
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
      subtitle={t('signup.step', { n: 2 })}
      footer={<Button label={t('common.continue')} onPress={submit} loading={busy} />}
    >
      <Text className="mb-5 text-sm text-ink-muted">{t('signup.phoneSubtitle')}</Text>
      <TextField
        label={t('signup.phoneLabel')}
        value={value}
        onChangeText={setValue}
        placeholder="09XX XXX XXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        error={error}
        onSubmitEditing={submit}
        autoFocus
      />
    </Screen>
  );
}
