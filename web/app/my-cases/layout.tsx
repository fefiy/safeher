import { requireSurvivor } from '@/lib/guards';

export default async function MyCasesLayout({ children }: { children: React.ReactNode }) {
  await requireSurvivor('/my-cases');
  return children;
}
