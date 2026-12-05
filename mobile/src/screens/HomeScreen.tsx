import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  ChevronRight,
  FileText,
  MapPin,
  MessageCircleHeart,
  Scale,
  SearchCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { SosButton } from '../components/SosButton';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import type { ThemeColors } from '../theme/colors';

type Tile = {
  route: 'Report' | 'HelpGuide' | 'ServicesMap' | 'CheckCase';
  title: string;
  desc: string;
  bg: string;
  color: keyof ThemeColors;
  icon: LucideIcon;
};

const TILES: Tile[] = [
  { route: 'Report', title: 'home.report', desc: 'home.reportDesc', bg: 'bg-brand-soft', color: 'brand', icon: FileText },
  { route: 'HelpGuide', title: 'home.guide', desc: 'home.guideDesc', bg: 'bg-lavender-soft', color: 'lavender', icon: MessageCircleHeart },
  { route: 'ServicesMap', title: 'home.map', desc: 'home.mapDesc', bg: 'bg-mint-soft', color: 'mint', icon: MapPin },
  { route: 'CheckCase', title: 'home.checkCase', desc: 'home.checkCaseDesc', bg: 'bg-peach-soft', color: 'peach', icon: SearchCheck },
];

export function HomeScreen({ navigation }: AppScreenProps<'Home'>) {
  const { t } = useTranslation();
  const session = useAppStore((s) => s.session);
  const resumeSetup = useAppStore((s) => s.resumeSetup);
  const needsSetup = Boolean(session && (!session.userId || !session.contacts.length || !session.pin));

  return (
    <Screen title={t('common.appName')} subtitle={t('home.tagline')} showBack={false}>
      <View className="mb-6">
        <SosButton />
      </View>

      {needsSetup ? (
        <Pressable
          onPress={() => resumeSetup()}
          accessibilityRole="button"
          className="mb-4 flex-row items-center rounded-3xl border border-brand bg-brand-soft px-4 py-3.5 active:opacity-80"
        >
          <View className="flex-1 pr-2">
            <Text className="text-sm font-bold text-ink">{t('home.finishSetup')}</Text>
            <Text className="mt-0.5 text-xs text-ink-muted">{t('home.finishSetupDesc')}</Text>
          </View>
          <Icon as={ChevronRight} size={20} color="brand" />
        </Pressable>
      ) : null}

      <View className="flex-row flex-wrap justify-between">
        {TILES.map((tile) => (
          <Pressable
            key={tile.route}
            onPress={() => navigation.navigate(tile.route)}
            accessibilityRole="button"
            accessibilityLabel={t(tile.title)}
            accessibilityHint={t(tile.desc)}
            className="mb-3 min-h-[132px] w-[48.5%] rounded-3xl border border-line bg-surface p-4 active:bg-surface-muted"
          >
            <View className={`mb-4 h-11 w-11 items-center justify-center rounded-2xl ${tile.bg}`}>
              <Icon as={tile.icon} size={22} color={tile.color} />
            </View>
            <Text className="text-[15px] font-bold text-ink">{t(tile.title)}</Text>
            <Text className="mt-1 text-xs leading-4 text-ink-muted">{t(tile.desc)}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => navigation.navigate('Rights')}
        accessibilityRole="button"
        accessibilityLabel={t('home.rights')}
        accessibilityHint={t('home.rightsDesc')}
        className="mb-3 min-h-[76px] flex-row items-center rounded-3xl border border-line bg-surface p-4 active:bg-surface-muted"
      >
        <View className="mr-3 h-11 w-11 items-center justify-center rounded-2xl bg-lavender-soft">
          <Icon as={Scale} size={22} color="lavender" />
        </View>
        <View className="flex-1 pr-2">
          <Text className="text-[15px] font-bold text-ink">{t('home.rights')}</Text>
          <Text className="mt-0.5 text-xs leading-4 text-ink-muted">{t('home.rightsDesc')}</Text>
        </View>
        <Icon as={ChevronRight} size={20} color="inkMuted" />
      </Pressable>

      <Pressable
        onPress={() => navigation.navigate('SosSettings')}
        accessibilityRole="button"
        className="mt-1 min-h-[56px] flex-row items-center rounded-3xl border border-line bg-surface px-4 py-4 active:bg-surface-muted"
      >
        <View className="mr-3 h-9 w-9 items-center justify-center rounded-xl bg-surface-muted">
          <Icon as={Settings} size={18} color="inkMuted" />
        </View>
        <Text className="flex-1 text-sm font-semibold text-ink">{t('home.settings')}</Text>
        <Icon as={ChevronRight} size={20} color="inkMuted" />
      </Pressable>
    </Screen>
  );
}
