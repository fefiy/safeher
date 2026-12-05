import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode, setAuthToken } from '../../api/client';
import { Screen } from '../../components/Screen';
import { Button, ErrorText, StepProgress, type TextInputRef } from '../../components/ui';
import { APP_CONFIG } from '../../config';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { useTheme } from '../../theme/useTheme';
import { maskPhone } from '../../utils/validation';
import { SIGNUP_STEPS } from './LanguageScreen';

const CODE_LENGTH = 6;
const RESEND_AFTER_S = 60;
const CODE_RE = /^\d{6}$/;

/**
 * Collects the SMS code: six boxes over one hidden input (works with SMS autofill),
 * moves on by itself when the sixth digit is typed. The contract's verify call also
 * needs the PIN, so verification happens on the next (PIN) screen.
 */
export function OtpScreen({ navigation }: SignupScreenProps<'Otp'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const finishSignup = useAppStore((s) => s.finishSignup);
  const input = useRef<TextInputRef>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [wait, setWait] = useState(RESEND_AFTER_S);

  const shownError = error ?? (signup.otpRejected ? t('signup.otpInvalid') : null);

  useEffect(() => {
    if (wait <= 0) {
      return;
    }
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = async (value = code) => {
    if (!CODE_RE.test(value)) {
      setError(t('signup.otpInvalid'));
      return;
    }
    if (!signup.phone) {
      navigation.navigate('Phone');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api.verifyOtp({
        phone: signup.phone,
        code: value,
        pin: signup.pin || '0000',
        language: signup.language,
      });
      setAuthToken(res.token);
      if (signup.contacts?.length) {
        await api.saveContacts({ userId: res.user.id, contacts: signup.contacts });
      }
      updateSignup({ userId: res.user.id, token: res.token, code: undefined, otpRejected: false });
      await finishSignup();
    } catch (err) {
      const c = errorCode(err);
      setError(c === 'invalid' ? t('signup.otpInvalid') : t(`errors.${c}`));
    } finally {
      setBusy(false);
    }
  };

  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    setError(null);
    if (signup.otpRejected) {
      updateSignup({ otpRejected: false });
    }
    if (digits.length === CODE_LENGTH) {
      submit(digits);
    }
  };

  const resend = async () => {
    if (!signup.phone || wait > 0) {
      return;
    }
    setResending(true);
    try {
      await api.sendOtp({ phone: signup.phone, language: signup.language });
      setError(null);
      setCode('');
      setWait(RESEND_AFTER_S);
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen
      title={t('signup.otpTitle')}
      header={<StepProgress step={5} total={SIGNUP_STEPS} label={t('signup.step', { n: 5 })} />}
      footer={
        <>
          <Button
            label={t('common.continue')}
            onPress={() => submit()}
            loading={busy}
            disabled={code.length < CODE_LENGTH}
          />
          <Button
            variant="ghost"
            label={t('common.skipForNow')}
            onPress={() => finishSignup()}
            disabled={busy}
          />
        </>
      }
    >
      <Text className="mb-5 text-sm leading-5 text-ink-muted">
        {t('signup.otpSubtitle', { phone: signup.phone ? maskPhone(signup.phone) : '' })}
      </Text>

      <Pressable
        onPress={() => input.current?.focus()}
        accessible={false}
        className="mb-2 flex-row justify-between"
      >
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const active = i === Math.min(code.length, CODE_LENGTH - 1);
          return (
            <View
              key={i}
              className={`h-14 w-[14.5%] items-center justify-center rounded-2xl border-2 bg-surface ${
                shownError ? 'border-sos' : active ? 'border-brand' : 'border-line'
              }`}
            >
              <Text className="text-2xl font-bold text-ink">{code[i] ?? ''}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={onChange}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        caretHidden
        selectionColor={colors.brand}
        accessibilityLabel={t('signup.otpLabel')}
        className="absolute h-px w-px opacity-0"
      />
      <ErrorText text={shownError} />
      {APP_CONFIG.useMockApi ? (
        <Text className="mt-2 text-xs text-ink-muted">{t('signup.otpMockHint')}</Text>
      ) : null}

      <View className="mt-6 items-start">
        <Button
          small
          variant="ghost"
          label={wait > 0 ? t('signup.otpResendIn', { s: wait }) : t('signup.otpResend')}
          onPress={resend}
          disabled={wait > 0}
          loading={resending}
        />
      </View>
    </Screen>
  );
}
