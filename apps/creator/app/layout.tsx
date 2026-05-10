import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { SiteFooter } from './_components/site-footer';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--swi-font-inter-loaded',
});

export const metadata: Metadata = {
  title: {
    default: 'swiStory — Imagine it. It’s real.',
    template: '%s · swiStory',
  },
  description:
    'AI-powered illustrated story creation. Type a prompt, get a complete illustrated story with cover and downloadable PDF in under five minutes.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.swistory.com'),
  openGraph: {
    title: 'swiStory',
    description: 'Imagine it. It’s real.',
    type: 'website',
    locale: 'en_US',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.className}>
      <body className="min-h-screen bg-swi-bg text-swi-ink antialiased">
        <div className="flex min-h-screen flex-col">
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
