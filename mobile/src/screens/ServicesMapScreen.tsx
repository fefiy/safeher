import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, Map, Marker, UserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import {
  ChevronRight,
  Clock,
  HandHeart,
  HeartHandshake,
  HeartPulse,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Scale,
  ShieldHalf,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import type { GeoPoint, Service, ServiceCategory } from '../api/contract';
import { api, errorCode } from '../api/client';
import { Screen } from '../components/Screen';
import { Banner, Button, Card, Chip, ErrorText, TextField } from '../components/ui';
import { APP_CONFIG } from '../config';
import type { AppScreenProps } from '../navigation/types';
import { useTheme } from '../theme/useTheme';
import { directionsUrl, formatDistance } from '../utils/geo';
import { getCurrentLocation } from '../utils/location';
import { normalizeCaseCode } from '../utils/validation';

const CATEGORIES: ServiceCategory[] = ['health', 'legal', 'psychosocial', 'protection'];

const CATEGORY_ICON: Record<ServiceCategory, LucideIcon> = {
  health: HeartPulse,
  legal: Scale,
  psychosocial: HeartHandshake,
  protection: ShieldHalf,
};

const CATEGORY_BG: Record<ServiceCategory, string> = {
  health: 'bg-brand-soft',
  legal: 'bg-lavender-soft',
  psychosocial: 'bg-mint-soft',
  protection: 'bg-peach-soft',
};

const CATEGORY_COLOR: Record<ServiceCategory, 'brand' | 'lavender' | 'mint' | 'peach'> = {
  health: 'brand',
  legal: 'lavender',
  psychosocial: 'mint',
  protection: 'peach',
};

export function ServicesMapScreen({ navigation, route }: AppScreenProps<'ServicesMap'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = route.params ?? {};
  const camera = useRef<CameraRef>(null);

  const [point, setPoint] = useState<GeoPoint>(APP_CONFIG.defaultLocation);
  const [hasLocation, setHasLocation] = useState(false);
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Service | null>(null);

  useEffect(() => {
    getCurrentLocation().then((loc) => {
      if (loc) {
        setPoint(loc);
        setHasLocation(true);
        camera.current?.easeTo({ center: [loc.lng, loc.lat], zoom: 13, duration: 600 });
      }
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.nearbyServices(point, category ?? undefined);
      setServices(res.services);
      if (params.focusServiceId) {
        const focus = res.services.find((s) => s.id === params.focusServiceId);
        if (focus) {
          setSelected(focus);
        }
      }
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
    } finally {
      setLoading(false);
    }
  }, [point, category, params.focusServiceId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const recenter = async () => {
    const loc = await getCurrentLocation();
    if (loc) {
      setPoint(loc);
      setHasLocation(true);
      camera.current?.easeTo({ center: [loc.lng, loc.lat], zoom: 14, duration: 500 });
    }
  };

  const select = (s: Service) => {
    setSelected(s);
    camera.current?.easeTo({ center: [s.location.lng, s.location.lat], zoom: 14, duration: 500 });
  };

  return (
    <Screen title={t('map.title')} scroll={false}>
      <View className="h-[45%] overflow-hidden border-y border-line">
        <Map
          style={{ flex: 1 }}
          mapStyle={APP_CONFIG.mapStyleUrl}
          logo={false}
          attribution
          compass={false}
        >
          <Camera
            ref={camera}
            initialViewState={{ center: [point.lng, point.lat], zoom: 12 }}
          />
          {hasLocation ? <UserLocation /> : null}
          {services.map((s) => (
            <Marker key={s.id} id={s.id} lngLat={[s.location.lng, s.location.lat]} onPress={() => select(s)}>
              <View
                style={{
                  width: selected?.id === s.id ? 26 : 20,
                  height: selected?.id === s.id ? 26 : 20,
                  borderRadius: 13,
                  borderWidth: 3,
                  borderColor: colors.surface,
                  backgroundColor: colors[CATEGORY_COLOR[s.category]],
                }}
              />
            </Marker>
          ))}
        </Map>
        <Pressable
          onPress={recenter}
          accessibilityRole="button"
          accessibilityLabel={t('map.recenter')}
          className="absolute bottom-3 right-3 h-11 w-11 items-center justify-center rounded-full border border-line bg-surface active:opacity-80"
        >
          <Icon as={LocateFixed} size={20} color="brand" />
        </Pressable>
      </View>

      <View className="px-5 pt-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chip label={t('map.all')} selected={category === null} onPress={() => setCategory(null)} />
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              icon={CATEGORY_ICON[c]}
              label={t(`map.categories.${c}`)}
              selected={category === c}
              onPress={() => setCategory(c)}
            />
          ))}
        </ScrollView>
      </View>

      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 24 }}>
        {loading ? <ActivityIndicator className="mt-6" color={colors.brand} /> : null}
        {error ? (
          <View className="mt-3">
            <Banner text={error} actionLabel={t('common.retry')} onAction={load} />
          </View>
        ) : null}
        {!loading && !error && services.length === 0 ? (
          <View className="mt-8 items-center">
            <Icon as={MapPin} size={28} color="inkMuted" />
            <Text className="mt-2 text-center text-sm text-ink-muted">{t('map.noServices')}</Text>
          </View>
        ) : null}

        {selected ? (
          <ServiceCard
            service={selected}
            reportId={params.reportId}
            caseCode={params.caseCode}
            reportToken={params.reportToken}
            onClose={() => setSelected(null)}
            onSent={() => navigation.popToTop()}
          />
        ) : (
          services.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => select(s)}
              accessibilityRole="button"
              className="mb-2 min-h-[64px] flex-row items-center rounded-2xl border border-line bg-surface p-3 active:bg-surface-muted"
            >
              <View className={`mr-3 h-10 w-10 items-center justify-center rounded-xl ${CATEGORY_BG[s.category]}`}>
                <Icon as={CATEGORY_ICON[s.category]} size={18} color={CATEGORY_COLOR[s.category]} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
                  {s.name}
                </Text>
                <Text className="text-xs text-ink-muted">
                  {t(`map.categories.${s.category}`)}
                  {s.distanceMeters != null ? ` · ${formatDistance(s.distanceMeters)}` : ''}
                </Text>
              </View>
              <Icon as={ChevronRight} size={20} color="inkMuted" />
            </Pressable>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

function ServiceCard({
  service,
  reportId,
  caseCode: initialCode,
  reportToken,
  onClose,
  onSent,
}: {
  service: Service;
  reportId?: string;
  caseCode?: string;
  reportToken?: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const [requesting, setRequesting] = useState(false);
  const [code, setCode] = useState(initialCode ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setRequesting(false);
    setSent(false);
    setError(null);
  }, [service.id]);

  const send = async () => {
    const caseCode = reportId ? undefined : normalizeCaseCode(code);
    if (!reportId && !caseCode) {
      setError(t('checkCase.invalidCode'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createReferral({
        reportId,
        caseCode: caseCode ?? undefined,
        reportToken,
        serviceId: service.id,
      });
      setSent(true);
    } catch (err) {
      const c = errorCode(err);
      setError(c === 'not_found' ? t('checkCase.notFound') : t(`errors.${c}`));
    } finally {
      setBusy(false);
    }
  };

  const distance = formatDistance(service.distanceMeters);

  return (
    <Card className="mt-1">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-base font-bold text-ink">{service.name}</Text>
          <Text className="mt-0.5 text-xs text-ink-muted">
            {t(`map.categories.${service.category}`)}
            {distance ? ` · ${t('map.away', { d: distance })}` : ''}
          </Text>
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10}>
          <Icon as={X} size={20} color="inkMuted" />
        </Pressable>
      </View>
      <View className="mt-3 flex-row items-start">
        <View className="mr-2 mt-0.5"><Icon as={MapPin} size={14} color="inkMuted" /></View>
        <Text className="flex-1 text-sm text-ink">{service.address}</Text>
      </View>
      {service.hours ? (
        <View className="mt-1.5 flex-row items-center">
          <View className="mr-2"><Icon as={Clock} size={14} color="inkMuted" /></View>
          <Text className="text-xs text-ink-muted">{service.hours}</Text>
        </View>
      ) : null}

      <View className="mt-4 flex-row">
        <View className="mr-2 flex-1">
          <Button
            variant="secondary"
            icon={Phone}
            label={t('common.call')}
            accessibilityLabel={`${t('common.call')} ${service.name}`}
            onPress={() => Linking.openURL(`tel:${service.phone}`)}
          />
        </View>
        <View className="flex-1">
          <Button
            variant="secondary"
            icon={Navigation}
            label={t('common.directions')}
            onPress={() => Linking.openURL(directionsUrl(service.location))}
          />
        </View>
      </View>

      {sent ? (
        <View className="mt-3 rounded-2xl bg-mint-soft p-3">
          <Text className="text-sm font-medium text-mint">{t('map.requestSent')}</Text>
          <View className="mt-2">
            <Button small variant="ghost" label={t('common.home')} onPress={onSent} />
          </View>
        </View>
      ) : requesting || reportId ? (
        <View className="mt-3">
          <Text className="mb-2 text-xs font-semibold text-ink-muted">{t('map.requestTitle')}</Text>
          {!reportId ? (
            <TextField
              label={t('map.requestCaseCode')}
              value={code}
              onChangeText={setCode}
              placeholder="SS-4821"
              autoCapitalize="characters"
              hint={t('map.requestNeedsReport')}
            />
          ) : null}
          <ErrorText text={error} />
          <Button icon={HandHeart} label={t('common.requestHelp')} onPress={send} loading={busy} />
        </View>
      ) : (
        <View className="mt-2">
          <Button icon={HandHeart} label={t('common.requestHelp')} onPress={() => setRequesting(true)} />
        </View>
      )}
    </Card>
  );
}
