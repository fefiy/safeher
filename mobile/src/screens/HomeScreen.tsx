import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/Screen';
import { SosButton } from '../components/SosButton';
import type { AppScreenProps, AppStackParamList } from '../navigation/types';

type Tile = {
  route: 'Report' | 'HelpGuide' | 'ServicesMap' | 'CheckCase';
  title: string;
  desc: string;
  bg: string;
  accent: string;
  icon: string;
};

const TILES: Tile[] = [
  { route: 'Report', title: 'home.report', desc: 'home.reportDesc', bg: 'bg-brand-soft', accent: 'text-brand', icon: '✎' },
  { route: 'HelpGuide', title: 'home.guide', desc: 'home.guideDesc', bg: 'bg-lavender-soft', accent: 'text-lavender', icon: '❝' },
  { route: 'ServicesMap', title: 'home.map', desc: 'home.mapDesc', bg: 'bg-mint-soft', accent: 'text-mint', icon: '⌖' },
  { route: 'CheckCase', title: 'home.checkCase', desc: 'home.checkCaseDesc', bg: 'bg-peach-soft', accent: 'text-peach', icon: '#' },
];

export function HomeScreen({ navigation }: AppScreenProps<'Home'>) {
  const { t } = useTranslation();

  return (
    <Screen title={t('common.appName')} subtitle={t('home.tagline')} showBack={false}>
      <View className="mb-5">
        <SosButton />
      </View>

      <View className="mb-3 flex-row flex-wrap justify-between">
        {TILES.map((tile) => (
          <Pressable
            key={tile.route}
            onPress={() => navigation.navigate(tile.route as keyof AppStackParamList as never)}
            accessibilityRole="button"
            accessibilityLabel={t(tile.title)}
            className="mb-3 w-[48.5%] rounded-3xl border border-line bg-surface p-4 active:opacity-80"
          >
            <View className={`mb-3 h-10 w-10 items-center justify-center rounded-2xl ${tile.bg}`}>
              <Text className={`text-lg font-bold ${tile.accent}`}>{tile.icon}</Text>
            </View>
            <Text className="text-sm font-semibold text-ink">{t(tile.title)}</Text>
            <Text className="mt-1 text-xs leading-4 text-ink-muted">{t(tile.desc)}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => navigation.navigate('SosSettings')}
        accessibilityRole="button"
        className="flex-row items-center justify-between rounded-3xl border border-line bg-surface px-4 py-4 active:opacity-80"
      >
        <Text className="text-sm font-semibold text-ink">⚙ {t('home.settings')}</Text>
        <Text className="text-lg text-ink-muted">›</Text>
      </Pressable>
    </Screen>
  );
}
