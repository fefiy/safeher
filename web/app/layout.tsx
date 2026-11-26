import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SafeHer — Caseworker Dashboard & Support API',
  description: 'Confidential GBV reporting, services map, and emergency support coordination.',
};

const COLOR_SCHEME_INIT = `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_INIT }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
