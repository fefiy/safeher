import type { MetadataRoute } from 'next';

// Team C. Installed on a phone, the app is called "Notes" with a plain notebook icon,
// so it gives no hint of SafeHer on a shared phone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Notes',
    short_name: 'Notes',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
