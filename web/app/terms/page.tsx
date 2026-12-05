import { LegalPage } from '@/components/site/legal-page';
import { getT } from '@/lib/i18n/server';

export default async function TermsPage() {
  const { t } = await getT();
  return <LegalPage title={t.legal.termsTitle} note={t.legal.draftNote} sections={t.legal.terms} />;
}
