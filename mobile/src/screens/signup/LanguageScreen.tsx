import React from 'react';
import { Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import type { Language } from '../../api/contract';
import { Icon } from '../../components/Icon';
import { Screen } from '../../components/Screen';
import { Button, ChoiceCard, StepProgress } from '../../components/ui';
import { LANGUAGES } from '../../i18n';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';

export const SIGNUP_STEPS = 5;

export function LanguageScreen({ navigation }: SignupScreenProps<'Language'>) {
  const { t, i18n } = useTranslation();
  const language = useAppStore((s) => s.signup.language);
  const updateSignup = useAppStore((s) => s.updateSignup);

  const choose = (lang: Language) => {
    updateSignup({ language: lang });
    i18n.changeLanguage(lang);
  };

  return (
    <Screen
      title={t('signup.languageTitle')}
      header={<StepProgress step={1} total={SIGNUP_STEPS} label={t('signup.step', { n: 1 })} />}
      footer={
        <Button
          label={t('common.continue')}
          onPress={() => {
            updateSignup({ step: 'Permissions' });
            navigation.navigate('Permissions');
          }}
        />
      }
    >
      <View className="mb-6 flex-row items-center rounded-3xl bg-brand-soft p-4">
        <View className="mr-3 h-11 w-11 items-center justify-center rounded-2xl bg-brand">
          <Icon as={ShieldCheck} size={22} color="brandFg" />
        </View>
        <View className="flex-1">
          <Text className="text-base font-bold text-ink">{t('common.appName')}</Text>
          <Text className="text-xs leading-4 text-ink-muted">{t('home.tagline')}</Text>
        </View>
      </View>
      <Text className="mb-4 text-sm text-ink-muted">{t('signup.languageSubtitle')}</Text>
      {LANGUAGES.map((lang) => (
        <ChoiceCard
          key={lang}
          title={t(`language.${lang}`)}
          selected={lang === language}
          onPress={() => choose(lang)}
        />
      ))}
    </Screen>
  );
}
