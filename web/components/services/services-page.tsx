import { Phone } from 'lucide-react';
import { getT } from '@/lib/i18n/server';
import { getServices } from '@/lib/services';
import { SERVICE_CATEGORY_SLUGS, type ServiceCategorySlug } from '@/lib/types';
import { ServiceDirectory } from './service-directory';

export async function ServicesPage({ active }: { active: ServiceCategorySlug | null }) {
  const [{ t }, all] = await Promise.all([getT(), getServices()]);
  const types = active ? (SERVICE_CATEGORY_SLUGS[active] as readonly string[]) : null;
  const services = types ? all.filter((s) => types.includes(s.category)) : all;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">
        {active ? t.categories[active] : t.services.title}
      </h1>
      <p className="mt-2 max-w-2xl text-ink-muted">{active ? t.categoryHints[active] : t.services.lead}</p>
      <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-sos">
        <Phone className="h-4 w-4" aria-hidden="true" />
        {t.services.emergency}
      </p>
      <div className="mt-6">
        <ServiceDirectory services={services} active={active} t={t.services} categories={t.categories} />
      </div>
    </div>
  );
}
