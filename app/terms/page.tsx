'use client';

import Link from 'next/link';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { useApp } from '@/components/Providers';

export default function TermsPage() {
  const { locale } = useApp();
  const isAr = locale === 'ar';

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-white">
          {isAr ? 'شروط الخدمة — EGAI Hive' : 'Terms of Service — EGAI Hive'}
        </h1>
        <p className="mt-3 text-sm text-slate-400">
          {isAr ? 'بوابة الوصول المبكر والدعوات' : 'Early Access & Invitation Portal'}
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '1. نطاق الوصول المبكر' : '1. Scope of Early Access'}
            </h2>
            <p>
              {isAr
                ? 'تُستخدم هذه البوابة فقط لحجز الوصول المبكر، والتحقق عبر واتساب، وإدارة تفضيلات التكامل المستقبلية، وبرنامج الدعوة المحدود لـ 3 أشخاص. حجز المقعد لا يضمن التفعيل الفوري ولا يمنح وصولاً تلقائياً للمنصة الكاملة.'
                : 'This portal is strictly for reserving early access, verifying WhatsApp contact numbers, recording future integration preferences, and redeeming 3-slot member invitations. Submitting a reservation does not guarantee immediate activation.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '2. قيود الدعوة والاستخدام السليم' : '2. Invitation Rules & Fair Use'}
            </h2>
            <p>
              {isAr
                ? 'يحصل كل حساب مفعّل على رابط دعوة شخصي واحد صالح لـ 3 عمليات تسجيل كحد أقصى. يُحظر إنشاء حسابات آلية أو مكررة.'
                : 'Each activated account receives one personal invitation link capped at 3 successful redemptions. Automated submissions or duplicate phone registrations are prohibited.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">
              {isAr ? '3. التفعيل والإيقاف' : '3. Activation & Suspension'}
            </h2>
            <p>
              {isAr
                ? 'يحتفظ مسؤولو EGAI Hive بالحق في تفعيل الحسابات على مراحل أو إيقاف الحسابات التي تخالف شروط البوابة.'
                : 'EGAI Hive administrators manage staged account activations and may suspend access where misuse or invalid registration activity is detected.'}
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
