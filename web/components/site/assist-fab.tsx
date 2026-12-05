'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircleHeart } from 'lucide-react';

export function AssistFab({ label }: { label: string }) {
  const pathname = usePathname();
  if (pathname.startsWith('/assist') || pathname.startsWith('/portal')) return null;

  return (
    <aside aria-label={label}>
      <Link
        href="/assist"
        aria-label={label}
        className="fixed bottom-5 right-5 z-30 inline-flex h-14 items-center gap-2 rounded-full bg-lavender px-5 text-sm font-semibold text-brand-fg shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lavender"
      >
        <MessageCircleHeart className="h-5 w-5" aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </Link>
    </aside>
  );
}
