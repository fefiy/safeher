import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The dashboard signs staff in with Supabase Auth in the browser. The URL and the
  // anon key are public by design (RLS protects the data); the service-role key is
  // never exposed. DASHBOARD_DEMO=true runs the dashboard on mock data.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? '',
    NEXT_PUBLIC_DASHBOARD_DEMO: process.env.DASHBOARD_DEMO ?? '',
  },
  async headers() {
    return [
      {
        // Staff pages and the tracking page must never be indexed or cached by proxies.
        source: '/(dashboard|t)/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default nextConfig;
