import { requireSurvivor } from '@/lib/guards';

export default async function ReferralLayout({ children }: { children: React.ReactNode }) {
  await requireSurvivor('/referral/new');
  return children;
}
