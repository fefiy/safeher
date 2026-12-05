import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { LegalQuestion } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { Button, Card, SectionLabel, TextField } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { normalizeQuestionCode } from '../utils/validation';

const STATUS_STYLE: Record<LegalQuestion['status'], string> = {
  open: 'bg-peach-soft',
  answered: 'bg-mint-soft',
  referred: 'bg-lavender-soft',
};

/** Read a lawyer's answer with the question code (Q-7315). */
export function CheckQuestionScreen({ route }: AppScreenProps<'CheckQuestion'>) {
  const { t, i18n } = useTranslation();
  const [code, setCode] = useState(route.params?.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LegalQuestion | null>(null);

  const check = async (value = code) => {
    const normalized = normalizeQuestionCode(value);
    if (!normalized) {
      setError(t('checkQuestion.invalidCode'));
      return;
    }
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      setResult((await api.getLegalQuestion(normalized)).question);
    } catch (err) {
      const c = errorCode(err);
      setError(c === 'not_found' ? t('checkQuestion.notFound') : t(`errors.${c}`));
    } finally {
      setBusy(false);
    }
  };

  // Opened straight after sending: show the status at once.
  const initial = route.params?.code;
  useEffect(() => {
    if (initial) {
      check(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Screen title={t('checkQuestion.title')}>
      <Text className="mb-4 text-sm text-ink-muted">{t('checkQuestion.subtitle')}</Text>
      <TextField
        label={t('checkQuestion.label')}
        value={code}
        onChangeText={setCode}
        placeholder="Q-7315"
        autoCapitalize="characters"
        autoCorrect={false}
        error={error}
        onSubmitEditing={() => check()}
      />
      <Button label={t('checkCase.check')} onPress={() => check()} loading={busy} />

      {result ? (
        <View className="mt-6">
          <Card>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-ink">{result.code}</Text>
              <View className={`rounded-full px-3 py-1 ${STATUS_STYLE[result.status]}`}>
                <Text className="text-xs font-semibold text-ink">{t(`checkQuestion.status.${result.status}`)}</Text>
              </View>
            </View>
            <Text className="mt-1 text-xs text-ink-muted">{t('checkCase.sentOn', { date: date(result.createdAt) })}</Text>
            <Text className="mt-3 text-sm leading-5 text-ink">{result.question}</Text>
          </Card>

          <SectionLabel text={t('checkQuestion.answer')} />
          {result.lawyerAnswer ? (
            <Card>
              <Text className="text-sm leading-6 text-ink">{result.lawyerAnswer}</Text>
              <Text className="mt-3 text-xs text-ink-muted">{t('rights.disclaimerShort')}</Text>
            </Card>
          ) : (
            <Text className="text-sm leading-5 text-ink-muted">{t('checkQuestion.waiting')}</Text>
          )}
        </View>
      ) : null}
    </Screen>
  );
}
