'use client';

import React from 'react';
import { COUNTRIES } from '@/lib/countries';
import { useApp } from './Providers';

interface PhoneFieldGroupProps {
  idPrefix: string;
  countryIso: string;
  onCountryChange: (iso: string) => void;
  phoneNumber: string;
  onPhoneChange: (val: string) => void;
  phonePlaceholder?: string;
  disabled?: boolean;
  error?: string;
}

export function PhoneFieldGroup({
  idPrefix,
  countryIso,
  onCountryChange,
  phoneNumber,
  onPhoneChange,
  phonePlaceholder,
  disabled,
  error,
}: PhoneFieldGroupProps) {
  const { locale, t } = useApp();
  const selectedCountry = COUNTRIES.find((c) => c.iso === countryIso) ?? COUNTRIES[0];

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor={`${idPrefix}-country`}
          className="mb-1.5 block text-sm font-medium text-slate-200"
        >
          {t.earlyAccess.countryLabel}
        </label>
        <select
          id={`${idPrefix}-country`}
          value={countryIso}
          onChange={(e) => onCountryChange(e.target.value)}
          disabled={disabled}
          className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white transition-colors focus:border-blue-500 focus:outline-none disabled:opacity-60"
        >
          {COUNTRIES.map((country) => (
            <option key={country.iso} value={country.iso}>
              {locale === 'ar' ? country.nameAr : country.nameEn} ({country.dialCode})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-phone`}
          className="mb-1.5 block text-sm font-medium text-slate-200"
        >
          {t.earlyAccess.phoneLabel}
        </label>
        <div className="flex items-stretch overflow-hidden rounded-lg border border-slate-700/80 bg-[#060B17] focus-within:border-blue-500">
          <span
            dir="ltr"
            className="inline-flex items-center border-e border-slate-800 bg-slate-900/70 px-3.5 font-mono text-sm text-slate-300 tabular-nums shrink-0"
          >
            {selectedCountry.dialCode}
          </span>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            dir="ltr"
            required
            disabled={disabled}
            value={phoneNumber}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder={phonePlaceholder ?? t.earlyAccess.phonePlaceholder}
            className="w-full bg-transparent px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
          />
        </div>
        {error && (
          <p className="mt-1.5 text-xs text-rose-400" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
