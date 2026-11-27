import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/Screen';
import { Button, Card } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';

/** Shows the case code once. It is not saved anywhere on the phone. */
export function ReportSubmittedScreen({ navigation, route }: AppScreenProps<'ReportSubmitted'>) {
  const { t } = useTranslation();
  const { caseCode, reportId, wantsHelp } = route.params;

  return (
    <Screen
      title={t('submitted.title')}
      showBack={false}
      footer={
        <View>
          {wantsHelp ? (
            <View className="mb-3">
              <Button
                label={t('submitted.chooseService')}
                onPress={() => navigation.replace('ServicesMap', { reportId, caseCode })}
              />
            </View>
          ) : null}
          <Button
            variant="secondary"
            label={t('common.home')}
            onPress={() => navigation.popToTop()}
          />
        </View>
      }
    >
      <Card className="mt-4 items-center py-8">
        <Text className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          {t('submitted.codeLabel')}
        </Text>
        <Text
          selectable
          accessibilityLabel={caseCode.split('').join(' ')}
          className="mt-3 text-5xl font-extrabold tracking-widest text-brand"
          testID="case-code"
        >
          {caseCode}
        </Text>
      </Card>
      <Text className="mt-5 text-sm leading-5 text-ink-muted">{t('submitted.writeDown')}</Text>
    </Screen>
  );
}
