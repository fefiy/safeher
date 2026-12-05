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
  // Browser gets only the public Supabase settings (RLS protects the data); the
  // service-role key is never exposed. DASHBOARD_DEMO=true runs the dashboard on mock data.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
    NEXT_PUBLIC_DASHBOARD_DEMO: process.env.DASHBOARD_DEMO ?? '',
    // Same rule as staffMfaRequired() in lib/mfa.ts.
    NEXT_PUBLIC_STAFF_MFA:
      process.env.STAFF_MFA !== 'off' && process.env.DEMO_MODE !== 'true' && process.env.DASHBOARD_DEMO !== 'true'
        ? 'required'
        : 'off',
  },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      ...[
        '/my-cases/:path*',
        '/portal/:path*',
        '/rights/questions/:path*',
        '/referral/:path*',
        '/account/:path*',
        '/mfa',
        '/dashboard/:path*',
        '/t/:path*',
      ].map((source) => ({ source, headers: PRIVATE })),
    ];
  },
};

export default nextConfig;
