'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, BookOpen, CircleHelp, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { useApp } from '@/components/Providers';

export default function HelpPage() {
  const { locale } = useApp();
  const ar = locale === 'ar';
  const faqs = ar ? [
    ['كيف أنشئ حسابًا؟', 'افتح صفحة إنشاء الحساب، أدخل اسمك وبريدك الإلكتروني وكلمة مرور قوية.'],
    ['هل محادثاتي محفوظة؟', 'تُحفظ المحادثات في حسابك بعد تفعيل ترحيل قاعدة البيانات رقم 004 على بيئة النشر.'],
    ['كيف أغير تعليمات Electron؟', 'افتح الإعدادات ثم التخصيص، اكتب معلوماتك والتعليمات المخصصة ثم احفظ التغييرات.'],
    ['هل Gmail وباقي التطبيقات متصلة؟', 'تظهر كتكاملات مخطط لها. الربط الفعلي يحتاج إعداد OAuth ومفاتيح كل مزود.'],
    ['هل نموذج Electron يعمل الآن؟', 'واجهة المحادثة جاهزة، لكن استدلال النموذج لن يعمل حتى نشر نقطة تشغيل النموذج وربطها واختبارها.'],
  ] : [
    ['How do I create an account?', 'Open Sign up, enter your name and email, and choose a strong password.'],
    ['Are my conversations saved?', 'Conversations are account-backed after migration 004 is applied to the deployment database.'],
    ['How do I change Electron instructions?', 'Open Settings → Personalization, edit your context and custom instructions, then save.'],
    ['Are Gmail and other apps connected?', 'They are listed as planned integrations. Live connections require each provider’s OAuth configuration and credentials.'],
    ['Is the Electron model live?', 'The chat interface is available, but inference requires a deployed model endpoint and integration testing.'],
  ];
  const Icon = ({ children }: { children: ReactNode }) => <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300">{children}</div>;
  return <div className="min-h-screen bg-[#050811] text-slate-100">
    <Header />
    <main className="mx-auto max-w-4xl px-5 py-14">
      <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/>{ar ? 'الرئيسية' : 'Home'}</Link>
      <div className="mt-8 flex items-center gap-4"><Icon><CircleHelp size={21}/></Icon><div><p className="text-xs uppercase tracking-[0.2em] text-blue-300">EGEI SUPPORT</p><h1 className="mt-1 text-3xl font-semibold">{ar ? 'مركز المساعدة' : 'Help center'}</h1></div></div>
      <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400">{ar ? 'إجابات سريعة عن الحساب ومساحة العمل والخصوصية والتكاملات.' : 'Quick answers about your account, workspace, privacy and integrations.'}</p>
      <div className="mt-9 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-5"><Icon><BookOpen size={20}/></Icon><h2 className="mt-4 font-medium">{ar ? 'الحساب والإعدادات' : 'Account & settings'}</h2><p className="mt-2 text-xs leading-6 text-slate-400">{ar ? 'إدارة ملفك وتعليماتك وبياناتك.' : 'Manage your profile, instructions and data.'}</p><Link className="mt-4 inline-block text-sm text-blue-300 hover:text-blue-200" href="/settings">{ar ? 'فتح الإعدادات' : 'Open settings'}</Link></div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-5"><Icon><ShieldCheck size={20}/></Icon><h2 className="mt-4 font-medium">{ar ? 'الخصوصية والأمان' : 'Privacy & security'}</h2><p className="mt-2 text-xs leading-6 text-slate-400">{ar ? 'تعرف على طريقة التعامل مع بياناتك.' : 'Learn how your data is handled.'}</p><Link className="mt-4 inline-block text-sm text-blue-300 hover:text-blue-200" href="/privacy">{ar ? 'سياسة الخصوصية' : 'Privacy policy'}</Link></div>
        <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-5"><Icon><Mail size={20}/></Icon><h2 className="mt-4 font-medium">{ar ? 'تواصل مع الدعم' : 'Contact support'}</h2><p className="mt-2 text-xs leading-6 text-slate-400">{ar ? 'أرسل استفسارك إلى فريق EGEI.' : 'Send a question to the EGEI team.'}</p><a className="mt-4 inline-block text-sm text-blue-300 hover:text-blue-200" href="mailto:support@egaihive.com">support@egaihive.com</a></div>
      </div>
      <section className="mt-12"><h2 className="text-xl font-semibold">{ar ? 'الأسئلة الشائعة' : 'Frequently asked questions'}</h2><div className="mt-5 divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-[#0b1120] px-5">{faqs.map(([q,a]) => <details key={q} className="py-5"><summary className="cursor-pointer text-sm font-medium">{q}</summary><p className="mt-3 text-sm leading-7 text-slate-400">{a}</p></details>)}</div></section>
      <div className="mt-8 flex items-center gap-2 text-xs text-slate-500"><Sparkles size={14}/>{ar ? 'تتطور هذه الصفحة مع إطلاق مزايا Electron.' : 'This page will evolve as Electron features ship.'}</div>
    </main>
    <Footer />
  </div>;
}
