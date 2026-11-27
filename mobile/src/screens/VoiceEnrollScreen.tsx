import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Check, CircleCheck, CircleX, Mic, RotateCcw, Trash2, Volume2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { Banner, Button, Card } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { ensureMicrophone } from '../sos/permissions';
import { SOS, type VoiceStatus, type VoiceTestResult } from '../sos/SOS';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';

type Phase = 'loading' | 'unavailable' | 'intro' | 'record' | 'saving' | 'ready';

/**
 * B3 enrollment: she says her code word 5 times, then can test it. All processing
 * happens on the phone (sherpa-onnx); no audio is stored or sent.
 */
export function VoiceEnrollScreen({ navigation }: AppScreenProps<'VoiceEnroll'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const updateSettings = useAppStore((s) => s.updateSettings);

  const [phase, setPhase] = useState<Phase>('loading');
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [count, setCount] = useState(0);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'success' } | null>(null);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<VoiceTestResult | null>(null);
  const recordingSession = useRef(false);

  const total = status?.samplesNeeded ?? 5;

  useEffect(() => {
    let alive = true;
    SOS.voice.status().then((s) => {
      if (!alive) return;
      setStatus(s);
      setPhase(!s.available ? 'unavailable' : s.enrolled ? 'ready' : 'intro');
    });
    return () => {
      alive = false;
      // Leaving in the middle of recording: drop the samples and resume listening.
      if (recordingSession.current) SOS.voice.enrollCancel().catch(() => {});
    };
  }, []);

  const begin = useCallback(async () => {
    setMessage(null);
    setTest(null);
    if (!(await ensureMicrophone())) {
      setMessage({ text: t('voice.failed.no_mic'), tone: 'error' });
      return;
    }
    await SOS.voice.enrollStart();
    recordingSession.current = true;
    setCount(0);
    setPhase('record');
  }, [t]);

  const recordOne = async () => {
    if (listening) return;
    setMessage(null);
    setListening(true);
    const r = await SOS.voice.enrollRecord();
    setListening(false);
    if (!r.ok) {
      setMessage({ text: t(`voice.failed.${r.reason}`), tone: 'error' });
      return;
    }
    setCount(r.count);
    if (r.count < total) {
      setMessage({ text: t('voice.gotIt'), tone: 'success' });
      return;
    }
    setPhase('saving');
    const done = await SOS.voice.enrollFinish();
    recordingSession.current = false;
    if (!done.ok) {
      setMessage({ text: t(`voice.failed.${done.reason}`), tone: 'error' });
      setPhase('intro');
      return;
    }
    await updateSettings({ voiceTriggerEnabled: true });
    setStatus((s) => (s ? { ...s, enrolled: true, enabled: true } : s));
    setPhase('ready');
  };

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    setTest(await SOS.voice.test());
    setTesting(false);
  };

  const remove = () =>
    Alert.alert(t('voice.delete'), '', [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteYes'),
        style: 'destructive',
        onPress: async () => {
          await SOS.voice.remove();
          await updateSettings({ voiceTriggerEnabled: false });
          setTest(null);
          setStatus((s) => (s ? { ...s, enrolled: false, enabled: false } : s));
          setPhase('intro');
        },
      },
    ]);

  return (
    <Screen
      title={t('voice.title')}
      subtitle={t('voice.beta')}
      footer={
        phase === 'intro' ? (
          <Button label={t('voice.start')} icon={Mic} onPress={begin} />
        ) : phase === 'ready' ? (
          <Button label={t('voice.finish')} onPress={() => navigation.goBack()} />
        ) : undefined
      }
    >
      {phase === 'loading' || phase === 'saving' ? (
        <View className="items-center py-16">
          <ActivityIndicator color={colors.brand} />
          {phase === 'saving' ? <Text className="mt-3 text-sm text-ink-muted">{t('voice.saving')}</Text> : null}
        </View>
      ) : null}

      {phase === 'unavailable' ? <Banner tone="info" text={t('voice.unavailable')} /> : null}

      {phase === 'intro' ? (
        <>
          {message ? <Banner text={message.text} tone={message.tone} /> : null}
          <Text className="mb-2 text-lg font-bold text-ink">{t('voice.introTitle')}</Text>
          <Text className="mb-5 text-sm leading-5 text-ink-muted">{t('voice.intro')}</Text>
          <Card>
            {(['tipQuiet', 'tipVolume', 'tipSame'] as const).map((k, i) => (
              <View key={k} className={`flex-row items-center py-2 ${i < 2 ? 'border-b border-line' : ''}`}>
                <View className="mr-3 h-7 w-7 items-center justify-center rounded-full bg-brand-soft">
                  <Text className="text-xs font-bold text-brand">{i + 1}</Text>
                </View>
                <Text className="flex-1 text-sm text-ink">{t(`voice.${k}`)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {phase === 'record' ? (
        <View className="items-center pt-4">
          <Text className="text-sm font-semibold text-ink-muted">
            {t('voice.sample', { n: Math.min(count + 1, total), total })}
          </Text>
          <View className="mt-3 flex-row" accessibilityLabel={t('voice.sample', { n: count, total })}>
            {Array.from({ length: total }, (_, i) => (
              <View
                key={i}
                className={`mx-1 h-8 w-8 items-center justify-center rounded-full ${
                  i < count ? 'bg-mint' : i === count ? 'border-2 border-brand' : 'bg-surface-muted'
                }`}
              >
                {i < count ? <Icon as={Check} size={16} color="#FFFFFF" strokeWidth={3} /> : null}
              </View>
            ))}
          </View>

          <Pressable
            onPress={recordOne}
            disabled={listening}
            accessibilityRole="button"
            accessibilityLabel={listening ? t('voice.listening') : t('voice.sayIt')}
            accessibilityState={{ busy: listening }}
            className={`mt-10 h-36 w-36 items-center justify-center rounded-full ${
              listening ? 'bg-sos' : 'bg-brand active:opacity-80'
            }`}
          >
            <Icon as={listening ? Volume2 : Mic} size={52} color={listening ? '#FFFFFF' : 'brandFg'} />
          </Pressable>
          <Text className="mt-6 text-center text-base font-semibold text-ink" accessibilityLiveRegion="polite">
            {listening ? t('voice.listening') : t('voice.sayIt')}
          </Text>
          {message ? (
            <View className="mt-4 w-full">
              <Banner text={message.text} tone={message.tone} />
            </View>
          ) : null}
        </View>
      ) : null}

      {phase === 'ready' ? (
        <>
          <View className="items-center pb-6 pt-2">
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-mint-soft">
              <Icon as={CircleCheck} size={30} color="mint" />
            </View>
            <Text className="text-xl font-bold text-ink">{t('voice.doneTitle')}</Text>
            <Text className="mt-2 text-center text-sm leading-5 text-ink-muted">{t('voice.done')}</Text>
          </View>

          <Card>
            <Text className="text-sm font-semibold text-ink">{t('voice.test')}</Text>
            <Text className="mt-1 text-xs text-ink-muted">{t('voice.testHint')}</Text>
            <View className="mt-3">
              <Button
                variant="secondary"
                icon={testing ? undefined : Mic}
                label={testing ? t('voice.listening') : t('voice.test')}
                onPress={runTest}
                loading={false}
                disabled={testing}
              />
            </View>
            {test ? (
              test.ok ? (
                <View className={`mt-3 rounded-2xl p-3 ${test.match ? 'bg-mint-soft' : 'bg-peach-soft'}`}>
                  <View className="flex-row items-center">
                    <Icon as={test.match ? CircleCheck : CircleX} size={18} color={test.match ? 'mint' : 'peach'} />
                    <Text className={`ml-2 flex-1 text-sm font-semibold ${test.match ? 'text-mint' : 'text-peach'}`}>
                      {test.match ? t('voice.testMatch') : t('voice.testNoMatch')}
                    </Text>
                  </View>
                  <Text className="mt-2 text-xs text-ink-muted">
                    {t('voice.testWord')} {test.wordMatch ? '✓' : '✗'} {test.wordDistance.toFixed(2)} / {test.wordThreshold.toFixed(2)}
                    {'   '}
                    {t('voice.testVoice')} {test.voiceMatch ? '✓' : '✗'} {test.voiceScore.toFixed(2)} / {test.voiceThreshold.toFixed(2)}
                  </Text>
                </View>
              ) : (
                <View className="mt-3">
                  <Banner text={t(`voice.failed.${test.reason}`)} />
                </View>
              )
            ) : null}
          </Card>

          <View className="mt-4">
            <Button variant="secondary" icon={RotateCcw} label={t('voice.retry')} onPress={begin} />
          </View>
          <View className="mt-2">
            <Button variant="ghost" icon={Trash2} label={t('voice.delete')} onPress={remove} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}
