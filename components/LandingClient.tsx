'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Lock,
  Mail,
  Shield,
} from 'lucide-react';
import heroVaultImg from '@/src/assets/images/egai_hive_vault_architecture_1797192122850.jpg';
import { Header } from './Header';
import { Footer } from './Footer';
import { PhoneFieldGroup } from './PhoneFieldGroup';
import { OtpVerificationBox } from './OtpVerificationBox';
import { IntegrationIcon } from './IntegrationIcon';
import { useApp } from './Providers';
import { INTEGRATIONS_META } from '@/lib/i18n';

interface ChallengeState {
  challengeId: string;
  phoneE164: string;
  deliveryMode: 'whatsapp_cloud' | 'demo';
  demoOtp?: string;
  notice: string;
}

export function LandingClient() {
  const { locale, isRtl, t } = useApp();

  // Reservation form state
  const [fullName, setFullName] = useState('');
  const [countryIso, setCountryIso] = useState('EG');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');

  const [step, setStep] = useState<'form' | 'otp' | 'confirmed'>('form');
  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [confirmedPhone, setConfirmedPhone] = useState('');
  const [confirmedName, setConfirmedName] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const DirectionalArrow = isRtl ? ArrowLeft : ArrowRight;

  async function requestReservationOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'reservation',
          fullName,
          countryIso,
          phoneNumber,
          email,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Unable to send verification code.');
        return;
      }
      setChallenge({
        challengeId: data.challengeId,
        phoneE164: data.phoneE164,
        deliveryMode: data.deliveryMode,
        demoOtp: data.demoOtp,
        notice: data.notice,
      });
      setOtpCode('');
      setStep('otp');
    } catch {
      setFormError('Network error while requesting verification code.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function verifyReservationOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setFormError(null);
    setIsVerifying(true);
    try {
      const res = await fetch('/api/reservations/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          otpCode,
          fullName,
          countryIso,
          phoneNumber,
          email,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Verification failed.');
        return;
      }
      setConfirmedName(data.fullName);
      setConfirmedPhone(data.phoneE164);
      setStep('confirmed');
    } catch {
      setFormError('Network error while verifying code.');
    } finally {
      setIsVerifying(false);
    }
  }

  function resetReservationFlow() {
    setStep('form');
    setChallenge(null);
    setOtpCode('');
    setFullName('');
    setPhoneNumber('');
    setEmail('');
    setFormError(null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="relative border-b border-slate-800/60 bg-[#050811]">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-7"
            >
              <p className="mb-4 text-xs font-medium tracking-wide text-blue-400">
                {t.hero.captionLabel}
              </p>

              <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
                {t.hero.headline}
              </h1>

              <p className="mt-5 max-w-xl text-lg font-medium text-slate-200 sm:text-xl">
                {t.hero.description}
              </p>

              <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-400">
                {t.hero.supporting}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href="#reserve"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-500 whitespace-nowrap"
                >
                  <span>{t.hero.primaryCta}</span>
                  <DirectionalArrow className="h-4 w-4" aria-hidden="true" />
                </a>

                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/50 px-5 py-3 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-slate-600 hover:bg-slate-900 hover:text-white whitespace-nowrap"
                >
                  {t.hero.secondaryCta}
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="relative min-h-[260px] overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0A101F] lg:col-span-5 lg:min-h-[380px]"
            >
              <Image
                src={heroVaultImg}
                alt="EGAI Hive precision obsidian architectural vault"
                fill
                priority
                referrerPolicy="no-referrer"
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 42vw"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#050811]/90 via-[#050811]/35 to-transparent"
              />
              <div className="relative flex h-full flex-col justify-end p-6">
                <p className="text-sm font-medium text-white">{t.brand}</p>
                <p className="mt-1 text-xs text-slate-300">{t.hero.captionDetail}</p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. About / Philosophy / Early Access Principles */}
        <section
          id="about"
          className="border-b border-slate-800/60 bg-[#070B16] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-violet-400">{t.whatIs.kicker}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
                {t.whatIs.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-400">
                {t.whatIs.lead}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {t.whatIs.pillars.map((pillar) => (
                <div
                  key={pillar.num}
                  className="rounded-xl border border-slate-800/80 bg-[#0A101F] p-6 transition-colors duration-150 hover:border-slate-700"
                >
                  <p className="font-mono text-xs font-medium text-blue-400 tabular-nums">
                    {pillar.num}
                  </p>
                  <h3 className="mt-2.5 text-lg font-semibold text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {pillar.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. User-Controlled Integrations Preview */}
        <section className="border-b border-slate-800/60 bg-[#050811] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-blue-400">
                {t.integrationsPreview.kicker}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
                {t.integrationsPreview.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-400">
                {t.integrationsPreview.subtitle}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {INTEGRATIONS_META.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800/80 bg-[#090E1B] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#0D1528] text-blue-400">
                        <IntegrationIcon provider={item.id} />
                      </div>
                      <span className="text-xs text-slate-500">
                        {locale === 'ar' ? item.categoryAr : item.categoryEn}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-white">
                      {locale === 'ar' ? item.nameAr : item.nameEn}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                      {locale === 'ar' ? item.permissionsAr : item.permissionsEn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Early Access Reservation & WhatsApp OTP Section */}
        <section
          id="reserve"
          className="border-b border-slate-800/60 bg-[#070B16] py-16 sm:py-24"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-blue-400">
                {t.earlyAccess.kicker}
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-3xl">
                {t.earlyAccess.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-400">
                {t.earlyAccess.subtitle}
              </p>

              <div className="mt-8 space-y-4 border-t border-slate-800/80 pt-6 text-sm text-slate-300">
                <div className="flex items-start gap-3">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
                  <p className="text-slate-400 leading-relaxed">
                    {locale === 'ar'
                      ? 'يتم حفظ الحجز فقط بعد إدخال رمز التحقق الصحيح عبر واتساب.'
                      : 'Reservations are saved only after your WhatsApp phone number passes 6-digit verification.'}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" aria-hidden="true" />
                  <p className="text-slate-400 leading-relaxed">
                    {locale === 'ar'
                      ? 'الحجز لا يمنح دخولاً تلقائياً؛ التفعيل يتم بواسطة الإدارة أو عبر دعوة من عضو مفعّل.'
                      : 'Reserving does not auto-activate an account. Activation happens via administrator approval or a member invitation.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 sm:p-8 lg:col-span-7">
              {step === 'form' && (
                <form onSubmit={requestReservationOtp} className="space-y-5">
                  <div>
                    <label
                      htmlFor="reserve-fullname"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.earlyAccess.fullNameLabel}
                    </label>
                    <input
                      id="reserve-fullname"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.earlyAccess.fullNamePlaceholder}
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <PhoneFieldGroup
                    idPrefix="reserve"
                    countryIso={countryIso}
                    onCountryChange={setCountryIso}
                    phoneNumber={phoneNumber}
                    onPhoneChange={setPhoneNumber}
                  />

                  <div>
                    <label
                      htmlFor="reserve-email"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.earlyAccess.emailLabel}
                    </label>
                    <input
                      id="reserve-email"
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.earlyAccess.emailPlaceholder}
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-300"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting ? t.earlyAccess.submittingBtn : t.earlyAccess.submitBtn}
                  </button>
                </form>
              )}

              {step === 'otp' && challenge && (
                <OtpVerificationBox
                  idPrefix="reserve"
                  phoneE164={challenge.phoneE164}
                  otpCode={otpCode}
                  onOtpChange={setOtpCode}
                  onVerify={verifyReservationOtp}
                  onResend={() => requestReservationOtp()}
                  onEditDetails={() => {
                    setStep('form');
                    setFormError(null);
                  }}
                  isVerifying={isVerifying}
                  isResending={isSubmitting}
                  verifyLabel={t.earlyAccess.verifyBtn}
                  verifyingLabel={t.earlyAccess.verifyingBtn}
                  deliveryMode={challenge.deliveryMode}
                  demoOtp={challenge.demoOtp}
                  notice={challenge.notice}
                  error={formError}
                />
              )}

              {step === 'confirmed' && (
                <div className="space-y-5 py-2" data-testid="reservation-confirmed">
                  <div className="flex items-center gap-3 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <h3 className="text-xl font-semibold text-white">
                      {t.earlyAccess.confirmedTitle}
                    </h3>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 text-sm text-slate-300">
                    <p className="font-medium text-white">{confirmedName}</p>
                    <p dir="ltr" className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                      {confirmedPhone}
                    </p>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-300">
                    {t.earlyAccess.confirmedBody}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href="/login"
                      className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
                    >
                      {t.earlyAccess.confirmedCheckStatus}
                    </Link>
                    <button
                      type="button"
                      onClick={resetReservationFlow}
                      className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                    >
                      {t.earlyAccess.confirmedAnother}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 5. FAQ Section */}
        <section id="faq" className="border-b border-slate-800/60 bg-[#050811] py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-violet-400">{t.faq.kicker}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {t.faq.title}
              </h2>
            </div>

            <div className="mt-8 divide-y divide-slate-800/80 border-y border-slate-800/80">
              {t.faq.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-1 text-start text-base font-medium text-white transition-colors hover:text-blue-300"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-blue-400' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Contact Section */}
        <section id="contact" className="bg-[#070B16] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 rounded-2xl border border-slate-800/80 bg-[#0A101F] p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-blue-400">{t.contact.kicker}</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {t.contact.title}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
                  {t.contact.body}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                <div className="rounded-xl border border-slate-800 bg-[#070B16] p-4">
                  <p className="text-xs text-slate-400">{t.contact.emailLabel}</p>
                  <a
                    href={`mailto:${t.contact.emailValue}`}
                    className="mt-1 inline-flex items-center gap-2 font-mono text-sm text-white hover:text-blue-400"
                  >
                    <Mail className="h-4 w-4 text-blue-400" aria-hidden="true" />
                    <span>{t.contact.emailValue}</span>
                  </a>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#070B16] p-4">
                  <p className="text-xs text-slate-400">{t.contact.partnershipsLabel}</p>
                  <a
                    href={`mailto:${t.contact.partnershipsValue}`}
                    className="mt-1 inline-flex items-center gap-2 font-mono text-sm text-white hover:text-blue-400"
                  >
                    <Mail className="h-4 w-4 text-violet-400" aria-hidden="true" />
                    <span>{t.contact.partnershipsValue}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
