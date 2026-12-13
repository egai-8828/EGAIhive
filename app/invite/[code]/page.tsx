'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, Ban, CheckCircle2, Ticket } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { PhoneFieldGroup } from '@/components/PhoneFieldGroup';
import { OtpVerificationBox } from '@/components/OtpVerificationBox';
import { useApp } from '@/components/Providers';

interface InviteMeta {
  code: string;
  ownerName: string;
  usedCount: number;
  maxUses: number;
  remaining: number;
  isExhausted: boolean;
  status: 'active' | 'exhausted';
}

interface InviteChallenge {
  challengeId: string;
  phoneE164: string;
  deliveryMode: 'whatsapp_cloud' | 'demo';
  demoOtp?: string;
  notice: string;
}

export default function InviteRegistrationPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const { t, setUserSession } = useApp();

  const code = String(params?.code ?? '');

  const [inviteMeta, setInviteMeta] = useState<InviteMeta | null>(null);
  const [metaState, setMetaState] = useState<'loading' | 'ready' | 'not_found' | 'exhausted'>('loading');

  const [fullName, setFullName] = useState('');
  const [countryIso, setCountryIso] = useState('EG');
  const [phoneNumber, setPhoneNumber] = useState('');

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [challenge, setChallenge] = useState<InviteChallenge | null>(null);
  const [otpCode, setOtpCode] = useState('');

  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadInvite() {
      setMetaState('loading');
      try {
        const res = await fetch(`/api/invitations/${encodeURIComponent(code)}`);
        if (!res.ok) {
          if (!cancelled) setMetaState('not_found');
          return;
        }
        const data = (await res.json()) as InviteMeta;
        if (!cancelled) {
          setInviteMeta(data);
          setMetaState(data.isExhausted ? 'exhausted' : 'ready');
        }
      } catch {
        if (!cancelled) setMetaState('not_found');
      }
    }
    if (code) loadInvite();
    return () => {
      cancelled = true;
    };
  }, [code]);

  async function requestInviteOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setIsSending(true);
    try {
      const res = await fetch('/api/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'invite',
          fullName,
          countryIso,
          phoneNumber,
          inviteCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'INVITE_EXHAUSTED') {
          setMetaState('exhausted');
        }
        setError(data.error || 'Unable to send verification code.');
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
      setError('Network error while requesting verification code.');
    } finally {
      setIsSending(false);
    }
  }

  async function verifyAndRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    setIsVerifying(true);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          otpCode,
          fullName,
          countryIso,
          phoneNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'INVITE_EXHAUSTED') {
          setMetaState('exhausted');
        }
        setError(data.error || 'Unable to redeem invitation.');
        return;
      }
      setUserSession(data.token, data.user);
      router.push('/portal');
    } catch {
      setError('Network error while activating your account.');
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />

      <main className="flex flex-1 items-center justify-center px-4 py-14 sm:px-6 lg:px-8">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 sm:p-8">
          {metaState === 'loading' && (
            <div className="space-y-4 py-6">
              <div className="h-7 w-56 animate-pulse rounded bg-slate-800" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-800/70" />
              <div className="h-40 animate-pulse rounded-xl bg-slate-800/40" />
            </div>
          )}

          {metaState === 'not_found' && (
            <div className="space-y-5 text-center" data-testid="invite-not-found">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-[#070B16] text-rose-400">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="text-2xl font-semibold text-white">
                {t.invitePage.invalidTitle}
              </h1>
              <p className="text-sm text-slate-400">{t.invitePage.invalidBody}</p>
              <Link
                href="/#reserve"
                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                {t.invitePage.reserveInstead}
              </Link>
            </div>
          )}

          {metaState === 'exhausted' && (
            <div className="space-y-5 text-center" data-testid="invite-exhausted">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-950/25 text-amber-400">
                <Ban className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="text-2xl font-semibold text-white">
                {t.invitePage.exhaustedTitle}
              </h1>
              <p className="text-sm leading-relaxed text-slate-400">
                {t.invitePage.exhaustedBody}
              </p>
              <Link
                href="/#reserve"
                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                {t.invitePage.reserveInstead}
              </Link>
            </div>
          )}

          {metaState === 'ready' && inviteMeta && (
            <div className="space-y-6">
              <div className="border-b border-slate-800/80 pb-5">
                <div className="flex items-center gap-2 text-blue-400">
                  <Ticket className="h-5 w-5" aria-hidden="true" />
                  <span className="text-xs font-medium">
                    {t.invitePage.invitedBanner}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                  {t.invitePage.invitedByPrefix} {inviteMeta.ownerName}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {t.invitePage.subtitle}
                </p>
                <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-800 bg-[#070B16] px-3.5 py-2.5 text-xs">
                  <span className="text-slate-400">{t.invitePage.slotsRemaining}</span>
                  <span dir="ltr" className="font-mono font-semibold text-emerald-400 tabular-nums">
                    {inviteMeta.remaining} / {inviteMeta.maxUses}
                  </span>
                </div>
              </div>

              {step === 'form' && (
                <form onSubmit={requestInviteOtp} className="space-y-5">
                  <div>
                    <label
                      htmlFor="invite-fullname"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.earlyAccess.fullNameLabel}
                    </label>
                    <input
                      id="invite-fullname"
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
                    idPrefix="invite"
                    countryIso={countryIso}
                    onCountryChange={setCountryIso}
                    phoneNumber={phoneNumber}
                    onPhoneChange={setPhoneNumber}
                  />

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-300"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSending}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{isSending ? t.earlyAccess.submittingBtn : t.invitePage.registerBtn}</span>
                  </button>
                </form>
              )}

              {step === 'otp' && challenge && (
                <OtpVerificationBox
                  idPrefix="invite"
                  phoneE164={challenge.phoneE164}
                  otpCode={otpCode}
                  onOtpChange={setOtpCode}
                  onVerify={verifyAndRedeem}
                  onResend={() => requestInviteOtp()}
                  onEditDetails={() => {
                    setStep('form');
                    setError(null);
                  }}
                  isVerifying={isVerifying}
                  isResending={isSending}
                  verifyLabel={t.invitePage.verifyActivateBtn}
                  verifyingLabel={t.invitePage.verifyingBtn}
                  deliveryMode={challenge.deliveryMode}
                  demoOtp={challenge.demoOtp}
                  notice={challenge.notice}
                  error={error}
                />
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
