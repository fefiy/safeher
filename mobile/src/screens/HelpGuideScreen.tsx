import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { GeoPoint, GuideMessage, Service } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { SosButton } from '../components/SosButton';
import { Button, ErrorText } from '../components/ui';
import { APP_CONFIG } from '../config';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { getCurrentLocation } from '../utils/location';
import { useVoiceNote } from '../utils/useVoiceNote';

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
                  className="mb-2 mr-2 rounded-full border border-brand bg-brand-soft px-3 py-2 active:opacity-80"
                >
                  <Text className="text-xs font-semibold text-brand" numberOfLines={1}>
                    {services[id]?.name ?? t('home.map')} ›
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
              } ${micBusy ? 'opacity-50' : ''}`}
            >
              <Text className="text-lg">{voice.state === 'recording' ? '■' : '🎙'}</Text>
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('guide.placeholder')}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={t('guide.placeholder')}
              multiline
              className="mr-2 max-h-28 flex-1 rounded-3xl border border-line bg-surface px-4 py-3 text-sm text-ink"
            />
            <Button label={t('common.send')} onPress={() => send(text)} loading={busy} disabled={!text.trim()} />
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
      />
    </Screen>
  );
}
