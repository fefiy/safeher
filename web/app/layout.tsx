import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import { AssistFab } from '@/components/site/assist-fab';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { getT } from '@/lib/i18n/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'SafeHer',
  description: 'Confidential support and referrals for women in Ethiopia.',
  referrer: 'no-referrer',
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
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <AssistFab label={t.assistFab} />
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
