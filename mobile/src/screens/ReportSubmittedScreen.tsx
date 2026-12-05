import React from 'react';
import { Text, View } from 'react-native';
import { CircleCheck, HandHeart, Home, KeyRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { Button } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';

/** Shows the case code once. It is not saved anywhere on the phone. */
export function ReportSubmittedScreen({ navigation, route }: AppScreenProps<'ReportSubmitted'>) {
  const { t } = useTranslation();
  const { caseCode, reportId, referralToken, wantsHelp } = route.params;

  return (
    <Screen
      showBack={false}
      footer={
        <View>
          {wantsHelp ? (
            <View className="mb-3">
              <Button
                icon={HandHeart}
                label={t('submitted.chooseService')}
                onPress={() => navigation.replace('ServicesMap', { reportId, caseCode, reportToken: referralToken })}
              />
            </View>
          ) : null}
          <Button variant="secondary" icon={Home} label={t('common.home')} onPress={() => navigation.popToTop()} />
        </View>
      }
    >
      <View className="items-center pt-4">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-mint-soft">
          <Icon as={CircleCheck} size={34} color="mint" />
        </View>
        <Text accessibilityRole="header" className="text-center text-2xl font-bold text-ink">
          {t('submitted.title')}
        </Text>
      </View>

      <View className="mt-8 items-center rounded-3xl border-2 border-dashed border-brand bg-brand-soft px-4 py-8">
        <Text className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t('submitted.codeLabel')}</Text>
        <Text
          selectable
          accessibilityLabel={caseCode.split('').join(' ')}
          className="mt-3 text-5xl font-extrabold tracking-widest text-brand"
          testID="case-code"
        >
          {caseCode}
        </Text>
      </View>

      <View className="mt-5 flex-row items-start rounded-2xl bg-surface-muted p-4">
        <View className="mr-3 mt-0.5">
          <Icon as={KeyRound} size={18} color="inkMuted" />
        </View>
        <Text className="flex-1 text-sm leading-5 text-ink-muted">{t('submitted.writeDown')}</Text>
      </View>
    </Screen>
  );
}
