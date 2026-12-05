import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { CheckCircle2, EyeOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../api/client';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { Button, Card, TextField } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';

/**
 * Ask a lawyer anonymously (M7). No account, name or phone number is sent; she
 * gets a question code (Q-7315) to read the answer later. The code is shown once
 * and is not saved on the phone, so nothing here points to her.
 */
export function AskLawyerScreen({ navigation, route }: AppScreenProps<'AskLawyer'>) {
  const { t } = useTranslation();
  const language = useAppStore((s) => s.settings.language);
  const [question, setQuestion] = useState(route.params?.question ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const send = async () => {
    const q = question.trim();
    if (q.length < 5) {
      setError(t('askLawyer.tooShort'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.createLegalQuestion({
        question: q,
        language,
        aiAnswer: route.params?.aiAnswer,
      });
      setCode(res.code);
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setBusy(false);
    }
  };

  if (code) {
    return (
      <Screen
        title={t('askLawyer.sentTitle')}
        footer={
          <>
            <Button label={t('askLawyer.checkLater')} onPress={() => navigation.replace('CheckQuestion', { code })} />
            <Button variant="ghost" label={t('askLawyer.backHome')} onPress={() => navigation.popToTop()} />
          </>
        }
      >
        <View className="items-center pt-4">
          <View className="mb-4 h-14 w-14 items-center justify-center rounded-full bg-mint-soft">
            <Icon as={CheckCircle2} size={30} color="mint" />
          </View>
          <Text className="text-center text-sm leading-5 text-ink-muted">{t('askLawyer.sentBody')}</Text>
          <Card className="mt-6 w-full items-center">
            <Text className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t('askLawyer.yourCode')}
            </Text>
            <Text selectable className="mt-2 text-4xl font-bold tracking-widest text-ink" accessibilityLabel={code.split('').join(' ')}>
              {code}
            </Text>
          </Card>
          <Text className="mt-4 text-center text-xs leading-4 text-ink-muted">{t('askLawyer.keepCode')}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      title={t('askLawyer.title')}
      footer={<Button label={t('askLawyer.send')} onPress={send} loading={busy} disabled={!question.trim()} />}
    >
      <View className="mb-5 flex-row items-start rounded-2xl bg-surface-muted p-3">
        <View className="mr-2 mt-0.5">
          <Icon as={EyeOff} size={16} color="inkMuted" />
        </View>
        <Text className="flex-1 text-xs leading-4 text-ink-muted">{t('askLawyer.privacy')}</Text>
      </View>
      <TextField
        label={t('askLawyer.label')}
        value={question}
        onChangeText={(v) => {
          setQuestion(v);
          setError(null);
        }}
        placeholder={t('askLawyer.placeholder')}
        multiline
        maxLength={3000}
        error={error}
        textAlignVertical="top"
        style={{ minHeight: 140 }}
        autoFocus={!route.params?.question}
      />
    </Screen>
  );
}
