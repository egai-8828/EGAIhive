'use client';

import Link from 'next/link';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { useApp } from '@/components/Providers';

export default function PrivacyPage() {
  const { locale } = useApp();
  const isAr = locale === 'ar';

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-white">
          {isAr ? 'سياسة الخصوصية — EGAI Hive' : 'Privacy Policy — EGAI Hive'}
        </h1>
        <p className="mt-3 text-sm text-slate-400">
          {isAr ? 'التحكم بالبيانات وتفضيلات التكامل' : 'Data Ownership & Integration Controls'}
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '1. البيانات التي نجمعها في البوابة' : '1. Information Collected in This Portal'}
            </h2>
            <p>
              {isAr
                ? 'نجمع الاسم الكامل، والدولة، ورقم هاتف واتساب، والبريد الإلكتروني (اختياري) لإدارة قائمة الوصول المبكر والتحقق من الهوية.'
                : 'We collect your full name, country, WhatsApp phone number, and optional email address solely to verify your registration, manage early-access activation, and prevent duplicate sign-ups.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '2. أمان رموز التحقق' : '2. Verification Code Security'}
            </h2>
            <p>
              {isAr
                ? 'لا يتم تخزين رموز التحقق بصيغة نصية واضحة أبداً؛ يتم تجزئتها تشفيرياً مع فترة صلاحية محدودة وحد لعدد المحاولات.'
                : 'One-time verification codes are never stored in plaintext. Codes are cryptographically hashed with per-challenge salts, expire automatically, and are rate-limited.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '3. تفضيلات التكامل المستقبلية' : '3. Future Integration Preferences'}
            </h2>
            <p>
              {isAr
                ? 'في مرحلة الوصول المبكر، تسجّل تفضيلاتك فقط دون الوصول إلى بريدك أو ملفاتك. تتطلب أي اتصالات مستقبلية تفويض OAuth 2.0 صريحاً منك.'
                : 'During early access, selecting an integration stores only your preference. No external mailboxes, calendars, drives, or workspaces are accessed without a future explicit OAuth 2.0 authorization.'}
            </p>
          </section>
        </div>

        <div className="mt-10">
          <Link href="/" className="text-sm font-medium text-blue-400 hover:text-blue-300">
            {isAr ? 'العودة إلى الرئيسية' : 'Back to Home'}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
