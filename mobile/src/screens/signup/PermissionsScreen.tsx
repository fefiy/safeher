import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Check, MapPin, MessageSquare, Mic, Phone, type LucideIcon } from 'lucide-react-native';
import { Icon } from '../../components/Icon';
import { useTranslation } from 'react-i18next';
import { Screen } from '../../components/Screen';
import { Button, Card, ErrorText } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import {
  checkGroup,
  openSettings,
  requestGroup,
  type GroupStatus,
  type PermissionGroup,
} from '../../sos/permissions';
import { useAppStore } from '../../store/useAppStore';
import { errorCode } from '../../api/client';

const ITEMS: Array<{ group: PermissionGroup; title: string; desc: string; icon: LucideIcon }> = [
  { group: 'location', title: 'permissions.location', desc: 'permissions.locationDesc', icon: MapPin },
  { group: 'microphone', title: 'permissions.microphone', desc: 'permissions.microphoneDesc', icon: Mic },
  { group: 'sms', title: 'permissions.sms', desc: 'permissions.smsDesc', icon: MessageSquare },
  { group: 'phone', title: 'permissions.phone', desc: 'permissions.phoneDesc', icon: Phone },
];

/**
 * Explains each permission before asking. Used as the last signup step;
 * the same list is reachable later from SOS settings.
 */
export function PermissionsList() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Partial<Record<PermissionGroup, GroupStatus>>>({});

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      ITEMS.map(async ({ group }) => [group, await checkGroup(group)] as const),
    );
    setStatus(Object.fromEntries(entries));
  }, []);

  useEffect(() => {
    refresh();
    // Re-check when she comes back from Android settings.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  const ask = async (group: PermissionGroup) => {
    if (status[group] === 'blocked') {
      await openSettings();
      return;
    }
    const result = await requestGroup(group);
    setStatus((prev) => ({ ...prev, [group]: result }));
  };

  return (
    <View>
      {ITEMS.map(({ group, title, desc, icon }) => {
        const s = status[group];
        return (
          <Card key={group} className="mb-3">
            <View className="flex-row items-center justify-between">
              <View
                className={`mr-3 h-10 w-10 items-center justify-center rounded-2xl ${
                  s === 'granted' ? 'bg-mint-soft' : 'bg-brand-soft'
                }`}
              >
                <Icon as={icon} size={20} color={s === 'granted' ? 'mint' : 'brand'} />
              </View>
              <View className="flex-1 pr-3">
                <Text className="text-sm font-semibold text-ink">{t(title)}</Text>
                <Text className="mt-1 text-xs leading-4 text-ink-muted">{t(desc)}</Text>
              </View>
              {s === 'granted' ? (
                <View className="flex-row items-center rounded-full bg-mint-soft px-3 py-1.5">
                  <Icon as={Check} size={14} color="mint" strokeWidth={3} />
                  <Text className="ml-1 text-xs font-semibold text-mint">{t('permissions.granted')}</Text>
                </View>
              ) : (
                <Button
                  small
                  label={s === 'blocked' ? t('permissions.blocked') : t('permissions.allow')}
                  onPress={() => ask(group)}
                />
              )}
            </View>
          </Card>
        );
      })}
    </View>
  );
}

export function PermissionsScreen(_props: SignupScreenProps<'Permissions'>) {
  const { t } = useTranslation();
  const finishSignup = useAppStore((s) => s.finishSignup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      // Saving the session switches the app to Home.
      await finishSignup();
    } catch (err) {
      setError(t(`errors.${errorCode(err)}`));
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('permissions.title')}
      footer={
        <>
          <ErrorText text={error} />
          <Button label={t('permissions.finish')} onPress={finish} loading={busy} />
        </>
      }
    >
      <Text className="mb-5 text-sm text-ink-muted">{t('permissions.subtitle')}</Text>
      <PermissionsList />
    </Screen>
  );
}
