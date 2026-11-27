import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { MapPin, Mic, SendHorizontal, Square } from 'lucide-react-native';
import { Icon } from '../components/Icon';
import { useTranslation } from 'react-i18next';
import type { GeoPoint, GuideMessage, Service } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { SosButton } from '../components/SosButton';
import { ErrorText } from '../components/ui';
import { APP_CONFIG } from '../config';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { getCurrentLocation } from '../utils/location';
import { useVoiceNote } from '../utils/useVoiceNote';

/** One tap answers for the first message, so she doesn't have to find words. */
const QUICK_REPLIES = ['notSafe', 'hurt', 'legal', 'talk', 'leave'] as const;

interface ChatItem extends GuideMessage {
  id: string;
  suggestedServiceIds?: string[];
  showSOS?: boolean;
}

/**
 * Help guide chat (M2). The conversation lives only in this screen's memory and
 * is gone as soon as she leaves it.
 */
export function HelpGuideScreen({ navigation }: AppScreenProps<'HelpGuide'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const language = useAppStore((s) => s.settings.language);
  const list = useRef<FlatList<ChatItem>>(null);

  const [items, setItems] = useState<ChatItem[]>([
    { id: 'intro', role: 'assistant', content: t('guide.intro') },
  ]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<GeoPoint | undefined>();
  const [services, setServices] = useState<Record<string, Service>>({});
  const voice = useVoiceNote(language);

  useEffect(() => {
    getCurrentLocation().then((loc) => {
      const at = loc ?? APP_CONFIG.defaultLocation;
      if (loc) {
        setLocation(loc);
      }
      api
        .nearbyServices(at)
        .then((res) => setServices(Object.fromEntries(res.services.map((s) => [s.id, s]))))
        .catch(() => {});
    });
  }, []);

  const send = async (message: string) => {
    const content = message.trim();
    if (!content || busy) {
      return;
    }
    const history: GuideMessage[] = items
      .filter((i) => i.id !== 'intro')
      .map(({ role, content: c }) => ({ role, content: c }));
    setItems((prev) => [...prev, { id: `u${Date.now()}`, role: 'user', content }]);
    setText('');
    setBusy(true);
    setError(null);
    try {
      const res = await api.guide({ message: content, language, history, location });
      setItems((prev) => [
        ...prev,
        {
          id: `a${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          suggestedServiceIds: res.suggestedServiceIds,
          showSOS: res.showSOS,
        },
      ]);
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = async () => {
    if (voice.state === 'recording') {
      const transcript = await voice.stop();
      if (transcript) {
        setText(transcript);
      }
    } else if (voice.state === 'idle') {
      await voice.start();
    }
  };

  const renderItem = ({ item }: { item: ChatItem }) => {
    const mine = item.role === 'user';
    return (
      <View className={`mb-3 ${mine ? 'items-end' : 'items-start'}`}>
        <View
          className={`max-w-[85%] rounded-3xl px-4 py-3 ${
            mine ? 'rounded-br-md bg-brand' : 'rounded-bl-md border border-line bg-surface'
          }`}
        >
          <Text className={`text-sm leading-5 ${mine ? 'text-brand-fg' : 'text-ink'}`}>{item.content}</Text>
        </View>
        {item.showSOS ? (
          <View className="mt-2 w-full">
            <Text className="mb-2 text-xs font-semibold text-sos">{t('guide.sosNow')}</Text>
            <SosButton compact />
          </View>
        ) : null}
        {item.suggestedServiceIds?.length ? (
          <View className="mt-2 w-full">
            <Text className="mb-1.5 text-xs font-semibold text-ink-muted">{t('guide.suggested')}</Text>
            <View className="flex-row flex-wrap">
              {item.suggestedServiceIds.map((id) => (
                <Pressable
                  key={id}
                  onPress={() => navigation.navigate('ServicesMap', { focusServiceId: id })}
                  accessibilityRole="button"
                  className="mb-2 mr-2 min-h-[40px] max-w-full flex-row items-center rounded-full border border-brand bg-brand-soft px-3 py-2 active:opacity-80"
                >
                  <Icon as={MapPin} size={14} color="brand" />
                  <Text className="ml-1.5 shrink text-xs font-semibold text-brand" numberOfLines={1}>
                    {services[id]?.name ?? t('home.map')}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const micBusy = voice.state === 'transcribing';

  return (
    <Screen
      title={t('guide.title')}
      subtitle={t('guide.disclaimer')}
      scroll={false}
      footer={
        <View>
          <ErrorText
            text={
              error ??
              (voice.error === 'mic_denied'
                ? t('report.micDenied')
                : voice.error
                ? t(`errors.${voice.error}`)
                : null)
            }
          />
          {voice.state === 'recording' ? (
            <Text className="mb-2 text-xs font-semibold text-sos">{t('guide.listening')}</Text>
          ) : null}
          <View className="flex-row items-end">
            <Pressable
              onPress={toggleMic}
              disabled={micBusy}
              accessibilityRole="button"
              accessibilityLabel={t('report.voiceNote')}
              className={`mr-2 h-12 w-12 items-center justify-center rounded-full ${
                voice.state === 'recording' ? 'bg-sos' : 'bg-surface-muted'
              } ${micBusy ? 'opacity-50' : 'active:opacity-80'}`}
            >
              {micBusy ? (
                <ActivityIndicator size="small" color={colors.ink} />
              ) : (
                <Icon
                  as={voice.state === 'recording' ? Square : Mic}
                  size={20}
                  color={voice.state === 'recording' ? '#FFFFFF' : 'ink'}
                />
              )}
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('guide.placeholder')}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={t('guide.placeholder')}
              multiline
              className="mr-2 max-h-28 min-h-[48px] flex-1 rounded-3xl border border-line bg-surface px-4 py-3 text-[15px] text-ink"
            />
            <Pressable
              onPress={() => send(text)}
              disabled={busy || !text.trim()}
              accessibilityRole="button"
              accessibilityLabel={t('common.send')}
              accessibilityState={{ disabled: busy || !text.trim(), busy }}
              className={`h-12 w-12 items-center justify-center rounded-full bg-brand ${
                busy || !text.trim() ? 'opacity-40' : 'active:opacity-80'
              }`}
            >
              <Icon as={SendHorizontal} size={20} color="brandFg" />
            </Pressable>
          </View>
        </View>
      }
    >
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={
          busy ? (
            <View className="mb-3 flex-row items-center self-start rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3">
              <ActivityIndicator size="small" color={colors.lavender} />
              <Text className="ml-2 text-xs text-ink-muted">{t('guide.typing')}</Text>
            </View>
          ) : items.length === 1 ? (
            <View className="mt-1 flex-row flex-wrap" accessibilityLabel={t('guide.title')}>
              {QUICK_REPLIES.map((key) => (
                <Pressable
                  key={key}
                  onPress={() => send(t(`guide.quick.${key}`))}
                  accessibilityRole="button"
                  className={`mb-2 mr-2 min-h-[40px] justify-center rounded-full border px-4 py-2 active:opacity-80 ${
                    key === 'notSafe' ? 'border-sos bg-sos-soft' : 'border-line bg-surface'
                  }`}
                >
                  <Text className={`text-[13px] font-semibold ${key === 'notSafe' ? 'text-sos' : 'text-ink'}`}>
                    {t(`guide.quick.${key}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}
