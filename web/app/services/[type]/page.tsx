import { notFound } from 'next/navigation';
import { ServicesPage } from '@/components/services/services-page';
import { isCategorySlug } from '@/lib/types';

export default async function ServiceCategoryPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!isCategorySlug(type)) notFound();
  return <ServicesPage active={type} />;
}
