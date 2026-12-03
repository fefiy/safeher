import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, errorCode } from '../../api/client';
import {
  ContactsEditor,
  draftsFromContacts,
  validateContacts,
  type ContactDraft,
} from '../../components/ContactsEditor';
import { Screen } from '../../components/Screen';
import { Button, ErrorText, StepProgress } from '../../components/ui';
import type { SignupScreenProps } from '../../navigation/types';
import { useAppStore } from '../../store/useAppStore';
import { SIGNUP_STEPS } from './LanguageScreen';

export function ContactsScreen({ navigation }: SignupScreenProps<'Contacts'>) {
  const { t } = useTranslation();
  const userId = useAppStore((s) => s.signup.userId);
  const saved = useAppStore((s) => s.signup.contacts);
  const updateSignup = useAppStore((s) => s.updateSignup);
  const finishSignup = useAppStore((s) => s.finishSignup);
  const [drafts, setDrafts] = useState<ContactDraft[]>(draftsFromContacts(saved ?? []));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const result = validateContacts(drafts);
    if (!result.ok) {
      setError(t(result.error));
      return;
    }
    setError(null);
    if (userId) {
      setBusy(true);
      try {
        // The server sends each contact the "you were added" confirmation SMS.
        await api.saveContacts({ userId, contacts: result.contacts });
        updateSignup({ contacts: result.contacts });
        await finishSignup();
      } catch (err) {
        setError(t(`errors.${errorCode(err)}`));
      } finally {
        setBusy(false);
      }
      return;
    }
    updateSignup({ contacts: result.contacts, step: 'Phone' });
    navigation.navigate('Phone');
  };

  const skip = async () => {
    setError(null);
    if (userId) {
      await finishSignup();
      return;
    }
    updateSignup({ step: 'Phone' });
    navigation.navigate('Phone');
  };

  return (
    <Screen
      title={t('signup.contactsTitle')}
      header={<StepProgress step={4} total={SIGNUP_STEPS} label={t('signup.step', { n: 4 })} />}
      footer={
        <>
          <ErrorText text={error} />
          <Button label={t('common.continue')} onPress={submit} loading={busy} />
          <Button
            variant="ghost"
            label={t('common.skipForNow')}
            onPress={skip}
            disabled={busy}
          />
        </>
      }
    >
      <Text className="mb-5 text-sm leading-5 text-ink-muted">{t('signup.contactsSubtitle')}</Text>
      <ContactsEditor drafts={drafts} onChange={setDrafts} />
    </Screen>
  );
}
