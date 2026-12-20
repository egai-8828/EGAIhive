import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'EGEI — Meet Electron.',
  description:
    'EGEI builds artificial intelligence technology. Meet Electron, our AI model and intelligent assistant.',
  openGraph: {
    title: 'EGEI — Meet Electron.',
    description:
      'Meet Electron. Intelligence built to help you think, learn, create, and solve.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EGAI Hive — Your AI. Your Data. Your Choice.',
    description:
      'Meet Electron. Intelligence built to help you think, learn, create, and solve.',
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
      className="font-sans"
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
