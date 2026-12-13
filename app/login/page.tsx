'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Clock, Ban } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { PhoneFieldGroup } from '@/components/PhoneFieldGroup';
import { OtpVerificationBox } from '@/components/OtpVerificationBox';
import { useApp } from '@/components/Providers';

interface LoginChallenge {
  challengeId: string;
  phoneE164: string;
  deliveryMode: 'whatsapp_cloud' | 'demo';
  demoOtp?: string;
  notice: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { t, setUserSession } = useApp();

  const [countryIso, setCountryIso] = useState('EG');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [outcomeState, setOutcomeState] = useState<'form' | 'otp' | 'not_activated' | 'suspended'>('form');

  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestLoginOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setIsSending(true);
    try {
      const res = await fetch('/api/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'login',
          countryIso,
          phoneNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to send login code.');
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
      setOutcomeState('otp');
    } catch {
      setError('Network error while requesting verification code.');
    } finally {
      setIsSending(false);
    }
  }

  async function verifyLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    setIsVerifying(true);
    try {
      const res = await fetch('/api/auth/login/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          otpCode,
          countryIso,
          phoneNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed.');
        return;
      }

      if (data.outcome === 'activated') {
        setUserSession(data.token, data.user);
        router.push('/portal');
        return;
      }

      if (data.outcome === 'suspended') {
        setOutcomeState('suspended');
        return;
      }

      setOutcomeState('not_activated');
    } catch {
      setError('Network error while verifying login code.');
    } finally {
      setIsVerifying(false);
    }
  }

  function resetToPhone() {
    setOutcomeState('form');
    setChallenge(null);
    setOtpCode('');
    setError(null);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />

      <main className="flex flex-1 items-center justify-center px-4 py-14 sm:px-6 lg:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 sm:p-8">
          {outcomeState === 'form' && (
            <form onSubmit={requestLoginOtp} className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  {t.loginPage.title}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.loginPage.subtitle}
                </p>
              </div>

              <PhoneFieldGroup
                idPrefix="login"
                countryIso={countryIso}
                onCountryChange={setCountryIso}
                phoneNumber={phoneNumber}
                onPhoneChange={setPhoneNumber}
              />

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSending}
                className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSending ? t.loginPage.sendingOtp : t.loginPage.sendOtp}
              </button>

              <div className="border-t border-slate-800/80 pt-4 text-center">
                <Link
                  href="/#reserve"
                  className="text-xs font-medium text-slate-400 transition-colors hover:text-blue-400"
                >
                  {t.loginPage.noAccountCta}
                </Link>
              </div>
            </form>
          )}

          {outcomeState === 'otp' && challenge && (
            <OtpVerificationBox
              idPrefix="login"
              phoneE164={challenge.phoneE164}
              otpCode={otpCode}
              onOtpChange={setOtpCode}
              onVerify={verifyLoginOtp}
              onResend={() => requestLoginOtp()}
              onEditDetails={resetToPhone}
              isVerifying={isVerifying}
              isResending={isSending}
              verifyLabel={t.loginPage.verifyLogin}
              verifyingLabel={t.loginPage.verifyingLogin}
              deliveryMode={challenge.deliveryMode}
              demoOtp={challenge.demoOtp}
              notice={challenge.notice}
              error={error}
            />
          )}

          {outcomeState === 'not_activated' && (
            <div className="space-y-5" data-testid="login-not-activated">
              <div className="flex items-center gap-3 text-amber-400">
                <Clock className="h-6 w-6 shrink-0" aria-hidden="true" />
                <h1 className="text-xl font-semibold text-white">
                  {t.loginPage.pendingTitle}
                </h1>
              </div>

              <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 p-4 text-sm text-amber-100">
                {t.loginPage.pendingMessage}
              </div>

              <p className="text-sm leading-relaxed text-slate-400">
                {t.loginPage.pendingHint}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetToPhone}
                  className="rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700"
                >
                  {t.loginPage.tryAnother}
                </button>
                <Link
                  href="/"
                  className="text-sm font-medium text-slate-400 transition-colors hover:text-white"
                >
                  {t.nav.home}
                </Link>
              </div>
            </div>
          )}

          {outcomeState === 'suspended' && (
            <div className="space-y-5" data-testid="login-suspended">
              <div className="flex items-center gap-3 text-rose-400">
                <Ban className="h-6 w-6 shrink-0" aria-hidden="true" />
                <h1 className="text-xl font-semibold text-white">
                  {t.loginPage.suspendedTitle}
                </h1>
              </div>

              <div className="rounded-lg border border-rose-500/35 bg-rose-950/30 p-4 text-sm text-rose-200">
                {t.loginPage.suspendedMessage}
              </div>

              <button
                type="button"
                onClick={resetToPhone}
                className="rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700"
              >
                {t.loginPage.tryAnother}
              </button>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
