import type { PublicService } from '@/lib/types';

export function directionsUrl(s: Pick<PublicService, 'lat' | 'lng' | 'address' | 'name'>): string {
  const destination =
    s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : `${s.name}, ${s.address ?? 'Addis Ababa'}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
