'use client';

import React from 'react';
import { ShieldCheck, Info } from 'lucide-react';
import { useApp } from './Providers';

interface OtpVerificationBoxProps {
  idPrefix: string;
  phoneE164: string;
  otpCode: string;
  onOtpChange: (value: string) => void;
  onVerify: (e: React.FormEvent) => void;
  onResend: () => void;
  onEditDetails?: () => void;
  isVerifying: boolean;
  isResending: boolean;
  verifyLabel: string;
  verifyingLabel: string;
  deliveryMode: 'whatsapp_cloud' | 'demo';
  demoOtp?: string;
  notice: string;
  error?: string | null;
}

export function OtpVerificationBox({
  idPrefix,
  phoneE164,
  otpCode,
  onOtpChange,
  onVerify,
  onResend,
  onEditDetails,
  isVerifying,
  isResending,
  verifyLabel,
  verifyingLabel,
  deliveryMode,
  demoOtp,
  notice,
  error,
}: OtpVerificationBoxProps) {
  const { t } = useApp();

  return (
    <form onSubmit={onVerify} className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-blue-400">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-white">{t.earlyAccess.otpTitle}</h3>
        </div>
        <p className="text-sm text-slate-300">
          {t.earlyAccess.otpSubtitle}{' '}
          <span dir="ltr" className="font-mono font-medium text-white tabular-nums">
            {phoneE164}
          </span>
        </p>
      </div>

      {deliveryMode === 'demo' && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/30 bg-amber-950/25 p-3.5 text-xs text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold text-amber-300">{t.earlyAccess.demoBadge}</p>
              <p className="leading-relaxed text-amber-100/90">{notice}</p>
              {demoOtp && (
                <p className="pt-0.5 text-amber-100">
                  {t.earlyAccess.demoCodeLabel}{' '}
                  <span
                    data-testid="demo-otp-code"
                    className="ms-1.5 font-mono text-sm font-bold tracking-widest text-white tabular-nums"
                  >
                    {demoOtp}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {deliveryMode === 'whatsapp_cloud' && (
        <p className="text-xs text-slate-400">{notice}</p>
      )}

      <div>
        <label
          htmlFor={`${idPrefix}-otp-input`}
          className="mb-1.5 block text-sm font-medium text-slate-200"
        >
          {t.earlyAccess.otpLabel}
        </label>
        <input
          id={`${idPrefix}-otp-input`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          maxLength={6}
          required
          value={otpCode}
          onChange={(e) => onOtpChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-4 py-3 text-center font-mono text-xl font-semibold tracking-[0.4em] text-white tabular-nums placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
        />
      </div>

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
        disabled={isVerifying || otpCode.length !== 6}
        className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isVerifying ? verifyingLabel : verifyLabel}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
        <button
          type="button"
          onClick={onResend}
          disabled={isResending}
          className="font-medium text-blue-400 transition-colors hover:text-blue-300 disabled:opacity-50"
        >
          {t.earlyAccess.resendBtn}
        </button>

        {onEditDetails && (
          <button
            type="button"
            onClick={onEditDetails}
            className="font-medium text-slate-400 transition-colors hover:text-slate-200"
          >
            {t.earlyAccess.editDetailsBtn}
          </button>
        )}
      </div>
    </form>
  );
}
