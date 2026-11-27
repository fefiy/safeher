import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { launchImageLibrary, type Asset } from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import type { AbuseType, ConsentChoice, GeoPoint } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { Button, Chip, ErrorText, SectionLabel, TextField } from '../components/ui';
import type { AppScreenProps } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { deleteLocalFile } from '../utils/files';
import { getCurrentLocation } from '../utils/location';
import { useVoiceNote } from '../utils/useVoiceNote';

const ABUSE_TYPES: AbuseType[] = ['physical', 'sexual', 'emotional', 'economic', 'online'];
const WHEN = ['today', 'yesterday', 'week', 'earlier'] as const;
type When = (typeof WHEN)[number];
const MAX_PHOTOS = 4;

/** Rough date for each choice; she is not asked for an exact date. */
function occurredAtFor(when: When): string {
  const days = { today: 0, yesterday: 1, week: 3, earlier: 14 }[when];
  return new Date(Date.now() - days * 86400000).toISOString();
}

/**
 * Report form (M1). Everything lives in component state only and is gone once
 * the report is sent or she leaves the screen. Nothing is cached on the phone.
 */
export function ReportScreen({ navigation }: AppScreenProps<'Report'>) {
  const { t } = useTranslation();
  const language = useAppStore((s) => s.settings.language);
  const userId = useAppStore((s) => s.session?.userId ?? null);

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
        setDescription((prev) => (prev ? `${prev}\n${text}` : text));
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

  const submit = async () => {
    if (!abuseType) {
      setError(t('report.missingType'));
      return;
    }
    if (!description.trim()) {
      setError(t('report.missingDescription'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const evidencePaths: string[] = [];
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
      });
      await Promise.all(photos.map((p) => deleteLocalFile(p.uri)));
      navigation.replace('ReportSubmitted', {
        caseCode: res.caseCode,
        reportId: res.report.id,
        wantsHelp: consent === 'want_help',
      });
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
      setBusy(false);
    }
  };

  const voiceLabel =
    voice.state === 'recording'
      ? t('report.recording')
      : voice.state === 'transcribing'
      ? t('report.transcribing')
      : `🎙 ${t('report.voiceNote')}`;

  return (
    <Screen
      title={t('report.title')}
      footer={
        <>
          <ErrorText text={error} />
          <Button label={t('report.submit')} onPress={submit} loading={busy} />
        </>
      }
    >
      <Text className="mb-4 text-xs text-ink-muted">{t('report.intro')}</Text>

      <SectionLabel text={t('report.typeLabel')} />
      <View className="flex-row flex-wrap">
        {ABUSE_TYPES.map((type) => (
          <Chip
            key={type}
            label={t(`report.types.${type}`)}
            selected={abuseType === type}
            onPress={() => setAbuseType(type)}
          />
        ))}
      </View>

      <SectionLabel text={t('report.whenLabel')} />
      <View className="flex-row flex-wrap">
        {WHEN.map((w) => (
          <Chip key={w} label={t(`report.when.${w}`)} selected={when === w} onPress={() => setWhen(w)} />
        ))}
      </View>

      <SectionLabel text={t('report.whereLabel')} />
      <TextField
        label={t('report.wherePlaceholder')}
        value={place}
        onChangeText={setPlace}
      />
      <View className="mb-2 flex-row">
        {location ? (
          <Button
            small
            variant="secondary"
            label={`✓ ${t('report.locationAdded')} · ${t('report.removeLocation')}`}
            onPress={() => setLocation(null)}
          />
        ) : (
          <Button
            small
            variant="secondary"
            label={`⌖ ${t('report.useLocation')}`}
            onPress={addLocation}
            loading={locating}
          />
        )}
      </View>

      <SectionLabel text={t('report.descriptionLabel')} />
      <TextField
        label={t('report.descriptionLabel')}
        value={description}
        onChangeText={setDescription}
        placeholder={t('report.descriptionPlaceholder')}
        multiline
        numberOfLines={5}
        textAlignVertical="top"
        style={{ minHeight: 120 }}
        hint={fromVoice ? t('report.voiceReview') : undefined}
      />
      <Button
        variant={voice.state === 'recording' ? 'danger' : 'secondary'}
        label={voiceLabel}
        onPress={toggleVoice}
        disabled={voice.state === 'transcribing'}
      />
      <ErrorText
        text={
          voice.error === 'mic_denied'
            ? t('report.micDenied')
            : voice.error
            ? t(`errors.${voice.error}`)
            : null
        }
      />

      <SectionLabel text={t('report.photos')} />
      <View className="flex-row flex-wrap">
        {photos.map((p) => (
          <Pressable
            key={p.uri}
            onPress={() => removePhoto(p.uri)}
            accessibilityRole="button"
            accessibilityLabel={t('report.removePhoto')}
            className="mb-2 mr-2"
          >
            <Image source={{ uri: p.uri }} className="h-20 w-20 rounded-2xl" />
            <View className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-sos">
              <Text className="text-xs font-bold text-white">✕</Text>
            </View>
          </Pressable>
        ))}
        {photos.length < MAX_PHOTOS ? (
          <Pressable
            onPress={pickPhotos}
            accessibilityRole="button"
            className="mb-2 h-20 w-20 items-center justify-center rounded-2xl border border-dashed border-line bg-surface"
          >
            <Text className="text-2xl text-ink-muted">+</Text>
            <Text className="text-[10px] text-ink-muted">{t('report.addPhoto')}</Text>
          </Pressable>
        ) : null}
      </View>

      <SectionLabel text={t('report.consentLabel')} />
      {(['record_only', 'want_help'] as const).map((c) => {
        const selected = consent === c;
        return (
          <Pressable
            key={c}
            onPress={() => setConsent(c)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            className={`mb-3 rounded-3xl border p-4 ${
              selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface'
            }`}
          >
            <Text className="text-sm font-semibold text-ink">{t(`report.consent.${c}`)}</Text>
            <Text className="mt-1 text-xs text-ink-muted">{t(`report.consent.${c}Desc`)}</Text>
          </Pressable>
        );
      })}
    </Screen>
  );
}
