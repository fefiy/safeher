import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode, setAuthToken } from '../../api/client';
import { Screen } from '../../components/Screen';
import { Button, TextField } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { isValidPin } from '../../utils/validation';

export function PinScreen({ navigation }: SignupScreenProps<'Pin'>) {
  const { t } = useTranslation();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  const submit = async () => {
    if (!isValidPin(pin)) {
      setError(t('signup.pinInvalid'));
      return;
    }
    if (pin !== confirm) {
      setError(t('signup.pinMismatch'));
      return;
    }
    if (!signup.phone || !signup.code) {
      navigation.navigate('Phone');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api.verifyOtp({
        phone: signup.phone,
        code: signup.code,
        pin,
        language: signup.language,
      });
      setAuthToken(res.token);
      updateSignup({ userId: res.user.id, token: res.token, pin, code: undefined });
      navigation.navigate('Contacts');
    } catch (err) {
      const code = errorCode(err);
      if (code === 'invalid') {
        // Most likely a wrong SMS code: send her back to fix it.
        updateSignup({ code: undefined, otpRejected: true });
        navigation.navigate('Otp');
        return;
      }
      setError(t(`errors.${code}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('signup.pinTitle')}
      subtitle={t('signup.step', { n: 4 })}
      footer={<Button label={t('common.continue')} onPress={submit} loading={busy} />}
    >
      <Text className="mb-5 text-sm text-ink-muted">{t('signup.pinSubtitle')}</Text>
      <TextField
        label={t('signup.pinLabel')}
        value={pin}
        onChangeText={(v) => setPin(digits(v))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        autoFocus
      />
      <TextField
        label={t('signup.pinConfirmLabel')}
        value={confirm}
        onChangeText={(v) => setConfirm(digits(v))}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        error={error}
        onSubmitEditing={submit}
      />
    </Screen>
  );
}
