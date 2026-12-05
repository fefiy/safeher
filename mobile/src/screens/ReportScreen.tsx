import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { launchImageLibrary, type Asset } from 'react-native-image-picker';
import {
  Check,
  HandHeart,
  ImagePlus,
  LocateFixed,
  Lock,
  Mic,
  NotebookPen,
  Square,
  X,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import type { AbuseType, ConsentChoice, GeoPoint } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import {
  Button,
  Card,
  Chip,
  ChoiceCard,
  ErrorText,
  SectionLabel,
  StepProgress,
  TextField,
} from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { deleteLocalFile } from '../utils/files';
import { getCurrentLocation } from '../utils/location';
import { useVoiceNote } from '../utils/useVoiceNote';

const ABUSE_TYPES: AbuseType[] = ['physical', 'sexual', 'emotional', 'economic', 'online'];
const WHEN = ['today', 'yesterday', 'week', 'earlier'] as const;
type When = (typeof WHEN)[number];
const MAX_PHOTOS = 4;
const STEPS = 3;

/** Rough date for each choice; she is not asked for an exact date. */
function occurredAtFor(when: When): string {
  const days = { today: 0, yesterday: 1, week: 3, earlier: 14 }[when];
  return new Date(Date.now() - days * 86400000).toISOString();
}

/**
 * Report (M1) as three short steps: what happened → her words → her choice.
 * Everything lives in component state only and is gone once the report is sent or she
 * leaves the screen (or after the 1-minute auto-lock). Nothing is cached on the phone.
 */
export function ReportScreen({ navigation }: AppScreenProps<'Report'>) {
  const { t } = useTranslation();
  const language = useAppStore((s) => s.settings.language);
  const userId = useAppStore((s) => s.session?.userId ?? null);

  const [step, setStep] = useState(1);
  const [abuseType, setAbuseType] = useState<AbuseType | null>(null);
  const [when, setWhen] = useState<When>('today');
  const [place, setPlace] = useState('');
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [description, setDescription] = useState('');
  const [fromVoice, setFromVoice] = useState(false);
  const [photos, setPhotos] = useState<Asset[]>([]);
  const [consent, setConsent] = useState<ConsentChoice>('want_help');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const voice = useVoiceNote(language);

  const toggleVoice = async () => {
    if (voice.state === 'recording') {
      const text = await voice.stop();
      if (text) {
        setDescription((prev) => (prev ? `${prev} ${text}` : text));
        setFromVoice(true);
      }
    } else if (voice.state === 'idle') {
      await voice.start();
    }
  };

  const addLocation = async () => {
    setLocating(true);
    setLocation(await getCurrentLocation());
    setLocating(false);
  };

  const pickPhotos = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: MAX_PHOTOS - photos.length,
      includeBase64: false,
      quality: 0.8,
      maxWidth: 1600,
      maxHeight: 1600,
    });
    if (res.assets?.length) {
      setPhotos((prev) => [...prev, ...res.assets!].slice(0, MAX_PHOTOS));
    }
  };

  const removePhoto = (uri?: string) => {
    deleteLocalFile(uri);
    setPhotos((prev) => prev.filter((p) => p.uri !== uri));
  };

  const next = () => {
    if (step === 1 && !abuseType) {
      setError(t('report.missingType'));
      return;
    }
    if (step === 2 && !description.trim()) {
      setError(t('report.missingDescription'));
      return;
    }
    setError(null);
    setStep((s) => Math.min(STEPS, s + 1));
  };

  const back = step > 1 ? () => setStep((s) => s - 1) : undefined;

  const submit = async () => {
    if (!abuseType || !description.trim()) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const evidencePaths: string[] = [];
      const evidenceTokens: string[] = [];
      for (const [i, p] of photos.entries()) {
        if (!p.uri) {
          continue;
        }
        const res = await api.uploadEvidence({
          uri: p.uri,
          name: `photo-${i + 1}.jpg`,
          type: p.type ?? 'image/jpeg',
        });
        evidencePaths.push(res.path);
        evidenceTokens.push(res.uploadToken);
      }
      const res = await api.createReport({
        userId,
        abuseType,
        description: description.trim(),
        occurredAt: occurredAtFor(when),
        location,
        locationLabel: place.trim() || null,
        consent,
        evidencePaths,
        evidenceTokens,
      });
      await Promise.all(photos.map((p) => deleteLocalFile(p.uri)));
      navigation.replace('ReportSubmitted', {
        caseCode: res.caseCode,
        reportId: res.report.id,
        referralToken: res.referralToken,
        wantsHelp: consent === 'want_help',
      });
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
      setBusy(false);
    }
  };

  const stepNames = [t('report.steps.what'), t('report.steps.story'), t('report.steps.choice')];
  const recording = voice.state === 'recording';
  const transcribing = voice.state === 'transcribing';

  return (
    <Screen
      title={t('report.title')}
      onBack={back}
      header={
        <StepProgress
          step={step}
          total={STEPS}
          label={`${t('report.stepOf', { n: step })} · ${stepNames[step - 1]}`}
        />
      }
      footer={
        <>
          <ErrorText text={error} />
          <View className="mt-1">
            {step < STEPS ? (
              <Button label={t('report.next')} onPress={next} />
            ) : (
              <Button label={t('report.submit')} onPress={submit} loading={busy} />
            )}
          </View>
        </>
      }
    >
      {step === 1 ? (
        <>
          <View className="mb-2 flex-row items-start rounded-2xl bg-surface-muted p-3">
            <View className="mr-2 mt-0.5">
              <Icon as={Lock} size={14} color="inkMuted" />
            </View>
            <Text className="flex-1 text-xs leading-4 text-ink-muted">{t('report.intro')}</Text>
          </View>

          <SectionLabel text={t('report.typeLabel')} />
          <View className="flex-row flex-wrap">
            {ABUSE_TYPES.map((type) => (
              <Chip
                key={type}
                label={t(`report.types.${type}`)}
                selected={abuseType === type}
                onPress={() => {
                  setAbuseType(type);
                  setError(null);
                }}
              />
            ))}
          </View>

          <SectionLabel text={t('report.whenLabel')} />
          <View className="flex-row flex-wrap">
            {WHEN.map((w) => (
              <Chip key={w} label={t(`report.when.${w}`)} selected={when === w} onPress={() => setWhen(w)} />
            ))}
          </View>

          <SectionLabel text={`${t('report.whereLabel')} (${t('common.optional')})`} />
          <TextField label={t('report.wherePlaceholder')} value={place} onChangeText={setPlace} />
          {location ? (
            <View className="flex-row items-center justify-between rounded-2xl bg-mint-soft px-4 py-3">
              <View className="flex-row items-center">
                <Icon as={Check} size={16} color="mint" strokeWidth={3} />
                <Text className="ml-2 text-sm font-medium text-mint">{t('report.locationAdded')}</Text>
              </View>
              <Pressable onPress={() => setLocation(null)} accessibilityRole="button" hitSlop={10}>
                <Text className="text-sm font-semibold text-mint">{t('report.removeLocation')}</Text>
              </Pressable>
            </View>
          ) : (
            <Button
              small
              variant="secondary"
              icon={LocateFixed}
              label={t('report.useLocation')}
              onPress={addLocation}
              loading={locating}
            />
          )}
        </>
      ) : null}

      {step === 2 ? (
        <>
          <TextField
            label={t('report.descriptionLabel')}
            value={description}
            onChangeText={(v) => {
              setDescription(v);
              setError(null);
            }}
            placeholder={t('report.descriptionPlaceholder')}
            multiline
            textAlignVertical="top"
            style={{ minHeight: 160 }}
            hint={fromVoice ? t('report.voiceReview') : undefined}
          />

          <Pressable
            onPress={toggleVoice}
            disabled={transcribing}
            accessibilityRole="button"
            accessibilityLabel={recording ? t('report.recording') : t('report.voiceNote')}
            className={`mb-1 min-h-[56px] flex-row items-center rounded-2xl px-4 py-3 ${
              recording ? 'bg-sos' : 'border border-line bg-surface-muted'
            } ${transcribing ? 'opacity-60' : 'active:opacity-80'}`}
          >
            <View
              className={`mr-3 h-9 w-9 items-center justify-center rounded-full ${
                recording ? 'bg-white/25' : 'bg-brand-soft'
              }`}
            >
              <Icon as={recording ? Square : Mic} size={18} color={recording ? '#FFFFFF' : 'brand'} />
            </View>
            <Text className={`flex-1 text-sm font-semibold ${recording ? 'text-white' : 'text-ink'}`}>
              {recording ? t('report.recording') : transcribing ? t('report.transcribing') : t('report.voiceNote')}
            </Text>
          </Pressable>
          <ErrorText
            text={
              voice.error === 'mic_denied'
                ? t('report.micDenied')
                : voice.error
                ? t(`errors.${voice.error}`)
                : null
            }
          />

          <SectionLabel text={`${t('report.photos')} (${t('common.optional')})`} />
          <View className="flex-row flex-wrap">
            {photos.map((p) => (
              <Pressable
                key={p.uri}
                onPress={() => removePhoto(p.uri)}
                accessibilityRole="button"
                accessibilityLabel={t('report.removePhoto')}
                className="mb-2 mr-2"
              >
                <Image source={{ uri: p.uri }} className="h-24 w-24 rounded-2xl" />
                <View className="absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-full bg-ink/70">
                  <Icon as={X} size={14} color="#FFFFFF" strokeWidth={3} />
                </View>
              </Pressable>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable
                onPress={pickPhotos}
                accessibilityRole="button"
                accessibilityLabel={t('report.addPhoto')}
                className="mb-2 h-24 w-24 items-center justify-center rounded-2xl border-2 border-dashed border-line bg-surface active:bg-surface-muted"
              >
                <Icon as={ImagePlus} size={24} color="inkMuted" />
                <Text className="mt-1 text-[11px] text-ink-muted">{t('report.addPhoto')}</Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <SectionLabel text={t('report.consentLabel')} />
          <ChoiceCard
            icon={NotebookPen}
            title={t('report.consent.record_only')}
            description={t('report.consent.record_onlyDesc')}
            selected={consent === 'record_only'}
            onPress={() => setConsent('record_only')}
          />
          <ChoiceCard
            icon={HandHeart}
            title={t('report.consent.want_help')}
            description={t('report.consent.want_helpDesc')}
            selected={consent === 'want_help'}
            onPress={() => setConsent('want_help')}
          />

          <SectionLabel text={t('report.summary')} />
          <Card>
            <SummaryRow label={t('report.typeLabel')} value={abuseType ? t(`report.types.${abuseType}`) : '—'} onEdit={() => setStep(1)} />
            <SummaryRow label={t('report.whenLabel')} value={t(`report.when.${when}`)} onEdit={() => setStep(1)} />
            <SummaryRow
              label={t('report.whereLabel')}
              value={place.trim() || (location ? t('report.locationAdded') : t('report.noLocation'))}
              onEdit={() => setStep(1)}
            />
            <SummaryRow
              label={t('report.descriptionLabel')}
              value={description.trim()}
              lines={3}
              onEdit={() => setStep(2)}
            />
            <SummaryRow
              label={t('report.photos')}
              value={t('report.photosCount', { n: photos.length })}
              onEdit={() => setStep(2)}
              last
            />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function SummaryRow({
  label,
  value,
  onEdit,
  lines = 1,
  last = false,
}: {
  label: string;
  value: string;
  onEdit: () => void;
  lines?: number;
  last?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View className={`flex-row items-start py-2.5 ${last ? '' : 'border-b border-line'}`}>
      <View className="flex-1 pr-3">
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{label}</Text>
        <Text className="mt-0.5 text-sm text-ink" numberOfLines={lines}>
          {value}
        </Text>
      </View>
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${t('report.edit')} ${label}`} hitSlop={10}>
        <Text className="text-xs font-semibold text-brand">{t('report.edit')}</Text>
      </Pressable>
    </View>
  );
}
