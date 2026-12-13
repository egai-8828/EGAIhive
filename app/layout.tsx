import type { Metadata } from 'next';
import {
  Plus_Jakarta_Sans,
  IBM_Plex_Sans_Arabic,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/Providers';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-arabic',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EGAI Hive — Your AI. Your Data. Your Choice.',
  description:
    'Early access registration and invitation portal for EGAI Hive. Reserve your spot, verify via WhatsApp, and choose your future tool integrations.',
  openGraph: {
    title: 'EGAI Hive — Your AI. Your Data. Your Choice.',
    description:
      'One intelligent assistant. Your connected tools. Your control. Reserve your early access to EGAI Hive.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EGAI Hive — Your AI. Your Data. Your Choice.',
    description:
      'One intelligent assistant. Your connected tools. Your control. Reserve your early access to EGAI Hive.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      dir="ltr"
      data-scroll-behavior="smooth"
      className={`${jakarta.variable} ${ibmArabic.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen bg-[#050811] text-slate-100 antialiased selection:bg-blue-600/30 selection:text-white"
        suppressHydrationWarning
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
