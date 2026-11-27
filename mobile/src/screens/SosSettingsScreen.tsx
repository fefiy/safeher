import React, { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../api/client';
import {
  ContactsEditor,
  draftsFromContacts,
  validateContacts,
  type ContactDraft,
} from '../components/ContactsEditor';
import { Screen } from '../components/Screen';
import { Button, Card, Chip, ErrorText, SectionLabel, TextField } from '../components/ui';
import { LANGUAGES } from '../i18n';
import type { AppScreenProps } from '../navigation/types';
import { SOS } from '../sos/SOS';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { isBlockedEmergencyNumber, normalizeEthiopianPhone } from '../utils/validation';
import { PermissionsList } from './signup/PermissionsScreen';

export function SosSettingsScreen(_props: AppScreenProps<'SosSettings'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const session = useAppStore((s) => s.session);
  const settings = useAppStore((s) => s.settings);
  const setContacts = useAppStore((s) => s.setContacts);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const wipeEverything = useAppStore((s) => s.wipeEverything);

  const [drafts, setDrafts] = useState<ContactDraft[]>(draftsFromContacts(session?.contacts ?? []));
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [contactsSaved, setContactsSaved] = useState(false);
  const [savingContacts, setSavingContacts] = useState(false);

  const [testOn, setTestOn] = useState(settings.testContactPhone !== null);
  const [testPhone, setTestPhone] = useState(settings.testContactPhone ?? '');
  const [testError, setTestError] = useState<string | null>(null);
  const [enrollMsg, setEnrollMsg] = useState<string | null>(null);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [batteryOk, setBatteryOk] = useState(true);

  useEffect(() => {
    SOS.isIgnoringBatteryOptimizations()
      .then(setBatteryOk)
      .catch(() => {});
  }, []);

  /** B1: silent SMS / call to the saved test number only. */
  const runTest = async (kind: 'sms' | 'call') => {
    const number = settings.testContactPhone;
    if (!number) {
      setTestMsg(t('settings.testNeedsNumber'));
      return;
    }
    const ok = kind === 'sms' ? await SOS.testSms(number) : await SOS.testCall(number);
    setTestMsg(ok ? t('settings.testSent') : t('settings.testFailed'));
  };

  const fixBattery = async () => {
    await SOS.openBatterySettings();
    setBatteryOk(await SOS.isIgnoringBatteryOptimizations());
  };

  const saveContacts = async () => {
    const result = validateContacts(drafts);
    if (!result.ok) {
      setContactsError(t(result.error));
      return;
    }
    if (!session) {
      return;
    }
    setContactsError(null);
    setSavingContacts(true);
    try {
      await api.saveContacts({ userId: session.userId, contacts: result.contacts });
      await setContacts(result.contacts);
      setContactsSaved(true);
    } catch (err) {
      setContactsError(t(`errors.${errorCode(err)}`));
    } finally {
      setSavingContacts(false);
    }
  };

  const saveTestPhone = async () => {
    if (isBlockedEmergencyNumber(testPhone)) {
      setTestError(t('signup.contactsNo991'));
      return;
    }
    const phone = normalizeEthiopianPhone(testPhone);
    if (!phone) {
      setTestError(t('signup.phoneInvalid'));
      return;
    }
    setTestError(null);
    await updateSettings({ testContactPhone: phone });
  };

  const toggleTest = async (on: boolean) => {
    setTestOn(on);
    if (!on) {
      setTestError(null);
      await updateSettings({ testContactPhone: null });
    }
  };

  const enroll = async () => {
    const ok = await SOS.enrollCodeWord();
    setEnrollMsg(ok ? t('settings.saved') : t('settings.enrollUnavailable'));
  };

  const confirmWipe = () =>
    Alert.alert(t('settings.deleteAll'), t('settings.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.deleteYes'), style: 'destructive', onPress: () => wipeEverything() },
    ]);

  return (
    <Screen title={t('settings.title')}>
      <SectionLabel text={t('settings.contacts')} />
      <ContactsEditor
        drafts={drafts}
        onChange={(d) => {
          setDrafts(d);
          setContactsSaved(false);
        }}
      />
      <View className="mt-3">
        <ErrorText text={contactsError} />
        <Button
          label={contactsSaved ? `✓ ${t('settings.saved')}` : t('settings.saveContacts')}
          onPress={saveContacts}
          loading={savingContacts}
        />
      </View>

      <SectionLabel text={t('settings.testMode')} />
      <Card>
        <View className="flex-row items-center justify-between">
          <Text className="flex-1 pr-3 text-xs text-ink-muted">{t('settings.testModeDesc')}</Text>
          <Switch
            value={testOn}
            onValueChange={toggleTest}
            trackColor={{ true: colors.brand, false: colors.line }}
            accessibilityLabel={t('settings.testMode')}
          />
        </View>
        {testOn ? (
          <View className="mt-3">
            <TextField
              label={t('settings.testPhone')}
              value={testPhone}
              onChangeText={setTestPhone}
              keyboardType="phone-pad"
              error={testError}
            />
            <Button
              small
              label={settings.testContactPhone ? `✓ ${t('settings.saved')}` : t('common.save')}
              onPress={saveTestPhone}
            />
            {SOS.isNative ? (
              <View className="mt-3 flex-row">
                <View className="mr-2 flex-1">
                  <Button small variant="secondary" label={t('settings.testSms')} onPress={() => runTest('sms')} />
                </View>
                <View className="flex-1">
                  <Button small variant="secondary" label={t('settings.testCall')} onPress={() => runTest('call')} />
                </View>
              </View>
            ) : null}
            {testMsg ? <Text className="mt-2 text-xs text-ink-muted">{testMsg}</Text> : null}
          </View>
        ) : null}
      </Card>

      {SOS.isNative ? (
        <>
          <SectionLabel text={t('settings.battery')} />
          <Card>
            <Text className="mb-3 text-xs text-ink-muted">
              {batteryOk ? t('settings.batteryOk') : t('settings.batteryDesc')}
            </Text>
            {!batteryOk ? <Button small label={t('settings.batteryFix')} onPress={fixBattery} /> : null}
          </Card>
        </>
      ) : null}

      <SectionLabel text={t('settings.voiceTrigger')} />
      <Card>
        <View className="flex-row items-center justify-between">
          <Text className="flex-1 pr-3 text-xs text-ink-muted">{t('settings.voiceTriggerDesc')}</Text>
          <Switch
            value={settings.voiceTriggerEnabled}
            onValueChange={(v) => updateSettings({ voiceTriggerEnabled: v })}
            trackColor={{ true: colors.brand, false: colors.line }}
            accessibilityLabel={t('settings.voiceTrigger')}
          />
        </View>
        <View className="mt-3">
          <Button small variant="secondary" label={t('settings.enroll')} onPress={enroll} />
          {enrollMsg ? <Text className="mt-2 text-xs text-ink-muted">{enrollMsg}</Text> : null}
        </View>
      </Card>

      <SectionLabel text={t('permissions.title')} />
      <PermissionsList />

      <SectionLabel text={t('settings.language')} />
      <View className="flex-row flex-wrap">
        {LANGUAGES.map((lang) => (
          <Chip
            key={lang}
            label={t(`language.${lang}`)}
            selected={settings.language === lang}
            onPress={() => updateSettings({ language: lang })}
          />
        ))}
      </View>

      <SectionLabel text={t('settings.appearance')} />
      <View className="flex-row flex-wrap">
        {(['light', 'dark', 'auto'] as const).map((mode) => (
          <Chip
            key={mode}
            label={t(`settings.theme.${mode}`)}
            selected={settings.themeMode === mode}
            onPress={() => updateSettings({ themeMode: mode })}
          />
        ))}
      </View>

      <SectionLabel text={t('settings.deleteAll')} />
      <Card className="border-sos">
        <Text className="mb-3 text-xs text-ink-muted">{t('settings.deleteAllDesc')}</Text>
        <Button variant="danger" label={t('settings.deleteAll')} onPress={confirmWipe} />
      </Card>
    </Screen>
  );
}
