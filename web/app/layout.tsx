import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import { RegisterSW } from '@/components/pwa/register-sw';
import { AssistFab } from '@/components/site/assist-fab';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { getT } from '@/lib/i18n/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'SafeHer',
  description: 'Confidential support and referrals for women in Ethiopia.',
  referrer: 'no-referrer',
  // Installed-app icon for iOS. The file comes from Team C (public/icons).
  icons: { apple: '/icons/apple-touch-icon.png' },
};

// Matches the page background, so the installed app's bar looks plain.
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fff9fb' },
    { media: '(prefers-color-scheme: dark)', color: '#1a141d' },
  ],
};

const COLOR_SCHEME_INIT = `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getT();
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_INIT }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="sr-only z-50 rounded-2xl bg-brand px-4 py-2 font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          {t.nav.skip}
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        <AssistFab label={t.assistFab} />
        <RegisterSW />
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
