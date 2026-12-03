import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { CaseStatus, GetReportByCaseCodeResponse } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { Button, Card, SectionLabel, TextField } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { normalizeCaseCode } from '../utils/validation';

const STEPS: CaseStatus[] = ['received', 'contacted', 'supported', 'closed'];

function StatusSteps({ status }: { status: CaseStatus }) {
  const { t } = useTranslation();
  const current = STEPS.indexOf(status);
  return (
    <View className="mt-3 flex-row">
      {STEPS.map((step, i) => {
        const done = i <= current;
        return (
          <View key={step} className="flex-1 items-center">
            <View
              className={`mb-1.5 h-3 w-full ${done ? 'bg-brand' : 'bg-surface-muted'} ${
                i === 0 ? 'rounded-l-full' : ''
              } ${i === STEPS.length - 1 ? 'rounded-r-full' : ''}`}
            />
            <Text
              className={`text-center text-[11px] ${
                i === current ? 'font-bold text-ink' : 'text-ink-muted'
              }`}
            >
              {t(`checkCase.status.${step}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function CheckCaseScreen({ route }: AppScreenProps<'CheckCase'>) {
  const { t, i18n } = useTranslation();
  const [code, setCode] = useState(route.params?.caseCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GetReportByCaseCodeResponse | null>(null);

  const check = async () => {
    const normalized = normalizeCaseCode(code);
    if (!normalized) {
      setError(t('checkCase.invalidCode'));
      return;
    }
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      setResult(await api.getReport(normalized));
    } catch (err) {
      const c = errorCode(err);
      setError(c === 'not_found' ? t('checkCase.notFound') : t(`errors.${c}`));
    } finally {
      setBusy(false);
    }
  };

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Screen title={t('checkCase.title')}>
      <Text className="mb-4 text-sm text-ink-muted">{t('checkCase.subtitle')}</Text>
      <TextField
        label={t('checkCase.label')}
        value={code}
        onChangeText={setCode}
        placeholder="SS-4821"
        autoCapitalize="characters"
        autoCorrect={false}
        error={error}
        onSubmitEditing={check}
      />
      <Button label={t('checkCase.check')} onPress={check} loading={busy} />

      {result ? (
        <View className="mt-6">
          <Card>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-ink">{result.report.caseCode}</Text>
              <Text className="text-xs text-ink-muted">
                {t('checkCase.sentOn', { date: date(result.report.createdAt) })}
              </Text>
            </View>
            <Text className="mt-3 text-xs font-semibold text-ink-muted">{t('checkCase.statusLabel')}</Text>
            <StatusSteps status={result.report.status} />
          </Card>

          <SectionLabel text={t('checkCase.referrals')} />
          {result.referrals.length === 0 ? (
            <Text className="text-sm text-ink-muted">{t('checkCase.noReferrals')}</Text>
          ) : (
            result.referrals.map((r) => (
              <Card key={r.id} className="mb-3">
                <Text className="text-sm font-semibold text-ink">{r.serviceName}</Text>
                <Text className="mt-0.5 text-xs text-ink-muted">
                  {t(`map.categories.${r.serviceCategory}`)} · {date(r.updatedAt)}
                </Text>
                <StatusSteps status={r.status} />
                {r.note ? (
                  <View className="mt-3 rounded-2xl bg-surface-muted px-3 py-2.5">
                    <Text className="text-sm leading-5 text-ink">{r.note}</Text>
                  </View>
                ) : null}
              </Card>
            ))
          )}
        </View>
      ) : null}
    </Screen>
  );
}
