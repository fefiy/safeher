import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { BookOpen, ChevronDown, MapPin, Mic, SearchCheck, SendHorizontal, Square, UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import type { GeoPoint, RightsCitation, Service } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { SosButton } from '../components/SosButton';
import { ErrorText } from '../components/ui';
import { APP_CONFIG } from '../config';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { getCurrentLocation } from '../utils/location';
import { useVoiceNote } from '../utils/useVoiceNote';

/** Example questions for a first tap, so she doesn't have to find legal words. */
const EXAMPLES = ['violence', 'childMarriage', 'forced', 'property', 'fgm'] as const;

type Item =
  | { id: string; kind: 'intro' }
  | { id: string; kind: 'question'; text: string }
  | { id: string; kind: 'answer'; question: string; text: string; citations: RightsCitation[] }
  | { id: string; kind: 'fallback'; question: string; serviceIds: string[] }
  | { id: string; kind: 'sos' };

/**
 * Know your rights (M7): she asks a legal question, the answer comes from Ethiopian
 * law with the articles cited. No good match → free legal aid nearby or an anonymous
 * question to a lawyer. Nothing is kept after she leaves the screen.
 */
export function RightsScreen({ navigation }: AppScreenProps<'Rights'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const language = useAppStore((s) => s.settings.language);
  const list = useRef<FlatList<Item>>(null);

  const [items, setItems] = useState<Item[]>([{ id: 'intro', kind: 'intro' }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<GeoPoint | undefined>();
  const [services, setServices] = useState<Record<string, Service>>({});
  const voice = useVoiceNote(language);

  useEffect(() => {
    getCurrentLocation().then((loc) => {
      if (loc) {
        setLocation(loc);
      }
      api
        .nearbyServices(loc ?? APP_CONFIG.defaultLocation, 'legal')
        .then((res) => setServices(Object.fromEntries(res.services.map((s) => [s.id, s]))))
        .catch(() => {});
    });
  }, []);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) {
      return;
    }
    const stamp = Date.now();
    setItems((prev) => [...prev, { id: `q${stamp}`, kind: 'question', text: q }]);
    setText('');
    setBusy(true);
    setError(null);
    try {
      const res = await api.rightsAsk({ text: q, language, location });
      const id = `a${stamp}`;
      const next: Item =
        res.type === 'answer'
          ? { id, kind: 'answer', question: q, text: res.text, citations: res.citations }
          : res.type === 'fallback'
          ? { id, kind: 'fallback', question: q, serviceIds: res.suggestedServiceIds }
          : { id, kind: 'sos' };
      setItems((prev) => [...prev, next]);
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

  const renderItem = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case 'intro':
        return (
          <View className="mb-3">
            <Bubble text={t('rights.intro')} />
            <Pressable
              onPress={() => navigation.navigate('CheckQuestion')}
              accessibilityRole="button"
              className="mt-1 min-h-[40px] flex-row items-center self-start rounded-full px-1 py-2 active:opacity-70"
            >
              <Icon as={SearchCheck} size={16} color="brand" />
              <Text className="ml-1.5 text-[13px] font-semibold text-brand">{t('rights.checkQuestion')}</Text>
            </Pressable>
          </View>
        );
      case 'question':
        return (
          <View className="mb-3 items-end">
            <View className="max-w-[85%] rounded-3xl rounded-br-md bg-brand px-4 py-3">
              <Text className="text-sm leading-5 text-brand-fg">{item.text}</Text>
            </View>
          </View>
        );
      case 'sos':
        return (
          <View className="mb-4">
            <Bubble text={t('rights.sos')} />
            <View className="mt-2">
              <SosButton compact />
            </View>
          </View>
        );
      case 'answer':
        return (
          <View className="mb-4">
            <Bubble text={item.text} />
            {item.citations.length ? (
              <View className="mt-2">
                <Text className="mb-1.5 text-xs font-semibold text-ink-muted">{t('rights.sources')}</Text>
                {item.citations.map((c) => (
                  <CitationCard key={`${c.lawName}-${c.article}`} citation={c} />
                ))}
              </View>
            ) : null}
            <AskLawyerLink
              label={t('rights.askLawyerAbout')}
              onPress={() => navigation.navigate('AskLawyer', { question: item.question, aiAnswer: item.text })}
            />
          </View>
        );
      case 'fallback':
        return (
          <View className="mb-4">
            <Bubble text={t('rights.noMatch')} />
            {item.serviceIds.length ? (
              <View className="mt-2 flex-row flex-wrap">
                {item.serviceIds.map((id) => (
                  <Pressable
                    key={id}
                    onPress={() => navigation.navigate('ServicesMap', { focusServiceId: id })}
                    accessibilityRole="button"
                    className="mb-2 mr-2 min-h-[40px] max-w-full flex-row items-center rounded-full border border-brand bg-brand-soft px-3 py-2 active:opacity-80"
                  >
                    <Icon as={MapPin} size={14} color="brand" />
                    <Text className="ml-1.5 shrink text-xs font-semibold text-brand" numberOfLines={1}>
                      {services[id]?.name ?? t('rights.legalAid')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Pressable
              onPress={() => navigation.navigate('AskLawyer', { question: item.question })}
              accessibilityRole="button"
              className="mt-1 min-h-[48px] flex-row items-center justify-center rounded-2xl bg-brand px-4 py-3 active:opacity-80"
            >
              <Icon as={UserRound} size={18} color="brandFg" />
              <Text className="ml-2 text-sm font-bold text-brand-fg">{t('rights.askLawyer')}</Text>
            </Pressable>
          </View>
        );
    }
  };

  const micBusy = voice.state === 'transcribing';
  const canSend = !busy && Boolean(text.trim());

  return (
    <Screen
      title={t('rights.title')}
      subtitle={t('rights.disclaimer')}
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
              placeholder={t('rights.placeholder')}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={t('rights.placeholder')}
              multiline
              maxLength={2000}
              className="mr-2 max-h-28 min-h-[48px] flex-1 rounded-3xl border border-line bg-surface px-4 py-3 text-[15px] text-ink"
            />
            <Pressable
              onPress={() => ask(text)}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel={t('common.send')}
              accessibilityState={{ disabled: !canSend, busy }}
              className={`h-12 w-12 items-center justify-center rounded-full bg-brand ${
                canSend ? 'active:opacity-80' : 'opacity-40'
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
              <Text className="ml-2 text-xs text-ink-muted">{t('rights.searching')}</Text>
            </View>
          ) : items.length === 1 ? (
            <View className="mt-1 flex-row flex-wrap">
              {EXAMPLES.map((key) => (
                <Pressable
                  key={key}
                  onPress={() => ask(t(`rights.examples.${key}`))}
                  accessibilityRole="button"
                  className="mb-2 mr-2 min-h-[40px] justify-center rounded-full border border-line bg-surface px-4 py-2 active:opacity-80"
                >
                  <Text className="text-[13px] font-semibold text-ink">{t(`rights.examples.${key}`)}</Text>
                </Pressable>
              ))}
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

function Bubble({ text }: { text: string }) {
  return (
    <View className="max-w-[92%] self-start rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3">
      <Text className="text-sm leading-5 text-ink">{text}</Text>
    </View>
  );
}

/** A cited article; tap to read the extract it was answered from. */
function CitationCard({ citation }: { citation: RightsCitation }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityHint={t('rights.citationHint')}
      className="mb-2 rounded-2xl bg-lavender-soft px-3.5 py-3 active:opacity-80"
    >
      <View className="flex-row items-start">
        <View className="mr-2 mt-0.5">
          <Icon as={BookOpen} size={16} color="lavender" />
        </View>
        <View className="flex-1">
          <Text className="text-[13px] font-bold text-ink">
            {citation.article} · {citation.lawName}
          </Text>
          {citation.title ? <Text className="mt-0.5 text-xs text-ink-muted">{citation.title}</Text> : null}
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon as={ChevronDown} size={16} color="inkMuted" />
        </View>
      </View>
      {open && citation.excerpt ? (
        <Text className="mt-2 text-xs leading-5 text-ink">{citation.excerpt}</Text>
      ) : null}
    </Pressable>
  );
}

function AskLawyerLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mt-1 min-h-[40px] flex-row items-center self-start rounded-full px-1 py-2 active:opacity-70"
    >
      <Icon as={UserRound} size={16} color="brand" />
      <Text className="ml-1.5 text-[13px] font-semibold text-brand">{label}</Text>
    </Pressable>
  );
}
