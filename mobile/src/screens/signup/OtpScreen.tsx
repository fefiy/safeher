import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../../api/client';
import { Screen } from '../../components/Screen';
import { Button, TextField } from '../../components/ui';
import { APP_CONFIG } from '../../config';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { maskPhone } from '../../utils/validation';

/**
 * Collects the SMS code. The contract's POST /api/auth/verify also needs the PIN,
 * so verification happens on the next (PIN) screen.
 */
export function OtpScreen({ navigation }: SignupScreenProps<'Otp'>) {
  const { t } = useTranslation();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const shownError = error ?? (signup.otpRejected ? t('signup.otpInvalid') : null);
  const [resending, setResending] = useState(false);

  const submit = () => {
    if (!/^\d{6}$/.test(code)) {
      setError(t('signup.otpInvalid'));
      return;
    }
    updateSignup({ code, otpRejected: false });
    navigation.navigate('Pin');
  };

  const resend = async () => {
    if (!signup.phone) {
      return;
    }
    setResending(true);
    try {
      await api.sendOtp({ phone: signup.phone, language: signup.language });
      setError(null);
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen
      title={t('signup.otpTitle')}
      subtitle={t('signup.step', { n: 3 })}
      footer={<Button label={t('common.continue')} onPress={submit} />}
    >
      <Text className="mb-5 text-sm text-ink-muted">
        {t('signup.otpSubtitle', { phone: signup.phone ? maskPhone(signup.phone) : '' })}
      </Text>
      <TextField
        label={t('signup.otpLabel')}
        value={code}
        onChangeText={(v) => {
          setCode(v.replace(/\D/g, '').slice(0, 6));
          setError(null);
          if (signup.otpRejected) {
            updateSignup({ otpRejected: false });
          }
        }}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        error={shownError}
        hint={APP_CONFIG.useMockApi ? t('signup.otpMockHint') : undefined}
        onSubmitEditing={submit}
        autoFocus
      />
      <Button label={t('signup.otpResend')} onPress={resend} variant="ghost" loading={resending} />
    </Screen>
  );
}
