import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Language } from '../../api/contract';
import { Screen } from '../../components/Screen';
import { Button } from '../../components/ui';
import { LANGUAGES } from '../../i18n';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';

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
      subtitle={t('signup.step', { n: 1 })}
      footer={<Button label={t('common.continue')} onPress={() => navigation.navigate('Phone')} />}
    >
      <Text className="mb-5 text-sm text-ink-muted">{t('signup.languageSubtitle')}</Text>
      <View>
        {LANGUAGES.map((lang) => {
          const selected = lang === language;
          return (
            <Pressable
              key={lang}
              onPress={() => choose(lang)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              className={`mb-3 rounded-3xl border px-5 py-4 ${
                selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface'
              }`}
            >
              <Text className="text-lg font-semibold text-ink">{t(`language.${lang}`)}</Text>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
