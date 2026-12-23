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
  title: 'EGAI.SHOP — أنشئ متجرك الإلكتروني بسهولة',
  description:
    'أنشئ متجرك الإلكتروني، أضف منتجاتك، وشارك رابطك مع عملائك. أدوات البيع وإدارة الطلبات في مكان واحد.',
  openGraph: {
    title: 'EGAI.SHOP — متجرك الإلكتروني على مزاجك',
    description:
      'منصة لإنشاء وإدارة المتاجر الإلكترونية بروابط مستقلة وأدوات بيع سهلة.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-scroll-behavior="smooth"
      className={`${jakarta.variable} ${ibmArabic.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen bg-[#fbfaf8] text-[#17221e] antialiased selection:bg-[#d18a43]/25 selection:text-[#173f32]"
        suppressHydrationWarning
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
