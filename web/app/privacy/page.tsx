import { LegalPage } from '@/components/site/legal-page';
import { getT } from '@/lib/i18n/server';

export default async function PrivacyPage() {
  const { t } = await getT();
  return <LegalPage title={t.legal.privacyTitle} note={t.legal.draftNote} sections={t.legal.privacy} />;
}
