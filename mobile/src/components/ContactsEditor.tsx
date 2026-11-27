import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { StoredContact } from '../storage/secure';
import { isBlockedEmergencyNumber, normalizeEthiopianPhone } from '../utils/validation';
import { Trash2, UserPlus, UserRound } from 'lucide-react-native';
import { Icon } from './Icon';
import { Button, TextField } from './ui';

export interface ContactDraft {
  name: string;
  phone: string;
}

export const MAX_CONTACTS = 3;

export function draftsFromContacts(contacts: StoredContact[]): ContactDraft[] {
  return contacts.length
    ? contacts.map((c) => ({ name: c.name, phone: c.phone }))
    : [{ name: '', phone: '' }];
}

/**
 * Validates 1–3 drafts. Returns the contacts ready to save, or an i18n error key.
 * Empty rows after the first are ignored.
 */
export function validateContacts(
  drafts: ContactDraft[],
): { ok: true; contacts: StoredContact[] } | { ok: false; error: string } {
  const filled = drafts.filter((d, i) => i === 0 || d.name.trim() || d.phone.trim());
  const contacts: StoredContact[] = [];
  for (const [i, d] of filled.entries()) {
    if (isBlockedEmergencyNumber(d.phone)) {
      return { ok: false, error: 'signup.contactsNo991' };
    }
    const phone = normalizeEthiopianPhone(d.phone);
    if (!d.name.trim() || !phone) {
      return { ok: false, error: 'signup.contactsInvalid' };
    }
    contacts.push({ name: d.name.trim(), phone, order: (i + 1) as 1 | 2 | 3 });
  }
  return { ok: true, contacts };
}

export function ContactsEditor({
  drafts,
  onChange,
}: {
  drafts: ContactDraft[];
  onChange: (next: ContactDraft[]) => void;
}) {
  const { t } = useTranslation();

  const update = (i: number, patch: Partial<ContactDraft>) =>
    onChange(drafts.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  return (
    <View>
      {drafts.map((d, i) => (
        <View key={i} className="mb-3 rounded-3xl border border-line bg-surface p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <View className="mr-2 h-8 w-8 items-center justify-center rounded-full bg-brand-soft">
                <Icon as={UserRound} size={16} color="brand" />
              </View>
              <Text className="text-sm font-semibold text-ink">{t('signup.contactN', { n: i + 1 })}</Text>
            </View>
            {drafts.length > 1 ? (
              <Pressable
                onPress={() => onChange(drafts.filter((_, j) => j !== i))}
                accessibilityRole="button"
                accessibilityLabel={`${t('signup.removeContact')} ${t('signup.contactN', { n: i + 1 })}`}
                hitSlop={12}
                className="flex-row items-center"
              >
                <Icon as={Trash2} size={14} color="sos" />
                <Text className="ml-1 text-xs font-semibold text-sos">{t('signup.removeContact')}</Text>
              </Pressable>
            ) : null}
          </View>
          <TextField
            label={t('signup.contactName')}
            value={d.name}
            onChangeText={(name) => update(i, { name })}
            autoCapitalize="words"
          />
          <TextField
            label={t('signup.contactPhone')}
            value={d.phone}
            onChangeText={(phone) => update(i, { phone })}
            keyboardType="phone-pad"
            placeholder="09XX XXX XXX"
          />
        </View>
      ))}
      {drafts.length < MAX_CONTACTS ? (
        <Button
          label={t('signup.addContact')}
          icon={UserPlus}
          variant="secondary"
          onPress={() => onChange([...drafts, { name: '', phone: '' }])}
        />
      ) : null}
    </View>
  );
}
