import type { Metadata } from 'next';
import { TrackingView } from './TrackingView';

export const metadata: Metadata = {
  title: 'SafeHer — live location',
  robots: { index: false, follow: false },
};

/** Public tracking page for trusted contacts (link in the SOS SMS). */
export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TrackingView token={token} />;
}
