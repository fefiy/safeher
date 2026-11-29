import React, { useRef, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/Screen';
import { Button, StepProgress, TextField, type TextInputRef } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { isValidPin } from '../../utils/validation';
import { SIGNUP_STEPS } from './LanguageScreen';

export function PinScreen({ navigation }: SignupScreenProps<'Pin'>) {
  const { t } = useTranslation();
  const signup = useAppStore((s) => s.signup);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const [pin, setPin] = useState(signup.pin ?? '');
  const [confirm, setConfirm] = useState(signup.pin ?? '');
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<TextInputRef>(null);

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  const submit = () => {
    if (!isValidPin(pin)) {
      setError(t('signup.pinInvalid'));
      return;
    }
    if (pin !== confirm) {
      setError(t('signup.pinMismatch'));
      return;
    }
    setError(null);
    updateSignup({ pin, step: 'Contacts' });
    navigation.navigate('Contacts');
  };

  const skip = () => {
    setError(null);
    updateSignup({ step: 'Contacts' });
    navigation.navigate('Contacts');
  };

  return (
    <Screen
      title={t('signup.pinTitle')}
      header={<StepProgress step={3} total={SIGNUP_STEPS} label={t('signup.step', { n: 3 })} />}
      footer={
        <>
          <Button
            label={t('common.continue')}
            onPress={submit}
            disabled={pin.length < 4 || confirm.length < 4}
          />
          <Button
            variant="ghost"
            label={t('common.skipForNow')}
            onPress={skip}
          />
        </>
      }
    >
      <Text className="mb-5 text-sm leading-5 text-ink-muted">{t('signup.pinSubtitle')}</Text>
      <TextField
        label={t('signup.pinLabel')}
        value={pin}
        onChangeText={(v) => {
          setPin(digits(v));
          setError(null);
        }}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
        autoFocus
      />
      <TextField
        ref={confirmRef}
        label={t('signup.pinConfirmLabel')}
        value={confirm}
        onChangeText={(v) => {
          setConfirm(digits(v));
          setError(null);
        }}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        error={error}
        onSubmitEditing={submit}
      />
    </Screen>
  );
}
