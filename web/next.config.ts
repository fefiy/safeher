import type { NextConfig } from 'next';

// Security headers. no-referrer: case and question codes in our URLs never reach other
// sites (maps, phone apps). Frames are refused so the site cannot be overlaid.
const SECURITY_HEADERS = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'microphone=(self), geolocation=(self), camera=()' },
];

// Private pages: never cached by the browser or a shared proxy, never indexed.
const PRIVATE = [{ key: 'Cache-Control', value: 'private, no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Expose only the public Supabase settings to the browser (RLS protects the data).
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
  },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      ...['/my-cases/:path*', '/portal/:path*', '/rights/questions/:path*', '/referral/:path*', '/account/:path*'].map((source) => ({
        source,
        headers: PRIVATE,
      })),
    ];
  },
};

export default nextConfig;
