'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, Lock, LogOut, UserCheck } from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { IntegrationIcon } from '@/components/IntegrationIcon';
import { useApp } from '@/components/Providers';
import { INTEGRATIONS_META } from '@/lib/i18n';
import { IntegrationProvider } from '@/lib/domain';

interface PortalPayload {
  user: {
    id: string;
    fullName: string;
    phoneE164: string;
    countryName: string;
    status: string;
  };
  integrations: Array<{
    provider: IntegrationProvider;
    selected: boolean;
    oauthStatus: string;
    updatedAt: string | null;
  }>;
  invitation: {
    code: string;
    usedCount: number;
    maxUses: number;
    remaining: number;
    isExhausted: boolean;
    status: 'active' | 'exhausted';
    redemptions: Array<{
      id: string;
      invitedName: string;
      redeemedAt: string;
    }>;
  };
}

export default function PortalPage() {
  const router = useRouter();
  const { locale, t, userToken, setUserSession } = useApp();

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingProvider, setSavingProvider] = useState<IntegrationProvider | null>(null);
  const [copied, setCopied] = useState(false);

  const loading = Boolean(userToken) && portal === null && error === null;

  useEffect(() => {
    if (!userToken) {
      return;
    }

    let cancelled = false;
    fetch('/api/portal', {
      headers: {
        Authorization: `Bearer ${userToken}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            setUserSession(null, null);
          }
          setError(data.error || 'Unable to load portal.');
          return;
        }
        setPortal(data);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Network error loading portal.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userToken, setUserSession]);

  async function toggleIntegration(provider: IntegrationProvider, nextSelected: boolean) {
    if (!userToken) return;
    setSavingProvider(provider);
    setError(null);
    try {
      const res = await fetch('/api/portal/integrations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ provider, selected: nextSelected }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update integration preference.');
        return;
      }
      setPortal(data);
    } catch {
      setError('Network error while saving preference.');
    } finally {
      setSavingProvider(null);
    }
  }

  function handleSignOut() {
    setUserSession(null, null);
    router.push('/login');
  }

  const inviteUrl =
    portal && typeof window !== 'undefined'
      ? `${window.location.origin}/invite/${portal.invitation.code}`
      : portal
        ? `/invite/${portal.invitation.code}`
        : '';

  async function handleCopyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />

      <main className="flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {!userToken && !loading && (
            <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-[#0B1120] p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-[#070B16] text-blue-400">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-xl font-semibold text-white">
                {t.portal.sessionRequiredTitle}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {t.portal.sessionRequiredBody}
              </p>
              <Link
                href="/login"
                className="mt-6 inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                {t.portal.goToLogin}
              </Link>
            </div>
          )}

          {userToken && loading && (
            <div className="space-y-8">
              <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-800/70" />
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-44 animate-pulse rounded-xl border border-slate-800 bg-[#0B1120]"
                  />
                ))}
              </div>
            </div>
          )}

          {portal && !loading && (
            <div className="space-y-12">
              {/* Welcome Banner */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-8 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                    {t.portal.welcomeTitle}
                  </h1>
                  <p className="mt-2 text-base text-slate-400">
                    {t.portal.welcomeSubtitle}
                  </p>
                  <p className="mt-3 text-xs text-slate-400">
                    <span>{portal.user.fullName}</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {portal.user.phoneE164}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-900 hover:text-white whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-300"
                >
                  {error}
                </div>
              )}

              {/* Section A: Integration Preferences */}
              <section aria-labelledby="portal-integrations-heading" className="space-y-6">
                <div className="max-w-2xl">
                  <h2
                    id="portal-integrations-heading"
                    className="text-xl font-semibold text-white"
                  >
                    {t.portal.integrationsTitle}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    {t.portal.integrationsSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {INTEGRATIONS_META.map((meta) => {
                    const state = portal.integrations.find(
                      (i) => i.provider === meta.id
                    );
                    const isSelected = Boolean(state?.selected);
                    const isBusy = savingProvider === meta.id;

                    return (
                      <div
                        key={meta.id}
                        className={`flex flex-col justify-between rounded-xl border p-5 transition-colors duration-150 ${
                          isSelected
                            ? 'border-blue-500/60 bg-[#0D162B]'
                            : 'border-slate-800/80 bg-[#0A101F]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <div
                              className={`flex h-10 w-10 items-center justify-center rounded-lg border ${
                                isSelected
                                  ? 'border-blue-500/40 bg-blue-600/15 text-blue-400'
                                  : 'border-slate-800 bg-[#070B16] text-slate-300'
                              }`}
                            >
                              <IntegrationIcon provider={meta.id} />
                            </div>
                            <span className="text-xs text-slate-500">
                              {locale === 'ar' ? meta.categoryAr : meta.categoryEn}
                            </span>
                          </div>

                          <h3 className="mt-4 text-base font-semibold text-white">
                            {locale === 'ar' ? meta.nameAr : meta.nameEn}
                          </h3>

                          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                            {locale === 'ar' ? meta.permissionsAr : meta.permissionsEn}
                          </p>
                        </div>

                        <div className="mt-5 space-y-3 border-t border-slate-800/80 pt-4">
                          <p className="text-xs text-slate-400">
                            {isSelected
                              ? t.portal.statusPreferred
                              : t.portal.statusNotConnected}
                          </p>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleIntegration(meta.id, !isSelected)}
                            className={`w-full rounded-lg px-4 py-2 text-xs font-semibold transition-colors duration-150 ${
                              isSelected
                                ? 'border border-blue-500/50 bg-blue-600/20 text-blue-200 hover:bg-blue-600/30'
                                : 'bg-slate-800 text-white hover:bg-slate-700'
                            } disabled:opacity-50`}
                          >
                            {isBusy
                              ? t.portal.savingBtn
                              : isSelected
                                ? t.portal.selectedBtn
                                : t.portal.selectBtn}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Section B: Invitation Program */}
              <section aria-labelledby="portal-invite-heading" className="space-y-6">
                <div className="max-w-2xl">
                  <h2
                    id="portal-invite-heading"
                    className="text-xl font-semibold text-white"
                  >
                    {t.portal.inviteTitle}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    {t.portal.inviteSubtitle}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#0A101F] p-6 sm:p-8">
                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                    {/* Link & Copy Box */}
                    <div className="space-y-4 lg:col-span-7">
                      <label
                        htmlFor="personal-invite-link"
                        className="block text-sm font-medium text-slate-200"
                      >
                        {t.portal.personalLinkLabel}
                      </label>
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                          id="personal-invite-link"
                          type="text"
                          readOnly
                          dir="ltr"
                          value={inviteUrl}
                          className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 font-mono text-xs text-slate-200 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
                        >
                          {copied ? (
                            <>
                              <Check className="h-4 w-4" aria-hidden="true" />
                              <span>{t.portal.copiedBtn}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" aria-hidden="true" />
                              <span>{t.portal.copyBtn}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="pt-2">
                        <p className="text-xs font-medium text-slate-300">
                          {t.portal.redeemedByTitle}
                        </p>
                        {portal.invitation.redemptions.length === 0 ? (
                          <p className="mt-1.5 text-xs text-slate-500">
                            {t.portal.noRedemptionsYet}
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {portal.invitation.redemptions.map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between border-b border-slate-800/70 pb-1.5 text-xs text-slate-300"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <UserCheck
                                    className="h-3.5 w-3.5 text-blue-400"
                                    aria-hidden="true"
                                  />
                                  <span>{item.invitedName}</span>
                                </span>
                                <span dir="ltr" className="font-mono text-slate-500 tabular-nums">
                                  {new Date(item.redeemedAt).toLocaleDateString()}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Counters */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
                      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B16] px-4 py-3.5">
                        <span className="text-xs text-slate-400">
                          {t.portal.usedLabel}
                        </span>
                        <span
                          dir="ltr"
                          data-testid="invite-used-count"
                          className="font-mono text-lg font-semibold text-white tabular-nums"
                        >
                          {portal.invitation.usedCount}/{portal.invitation.maxUses}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B16] px-4 py-3.5">
                        <span className="text-xs text-slate-400">
                          {t.portal.remainingLabel}
                        </span>
                        <span
                          dir="ltr"
                          data-testid="invite-remaining-count"
                          className="font-mono text-lg font-semibold text-white tabular-nums"
                        >
                          {portal.invitation.remaining}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#070B16] px-4 py-3.5">
                        <span className="text-xs text-slate-400">
                          {t.portal.statusLabel}
                        </span>
                        <span
                          data-testid="invite-status-label"
                          className={`text-sm font-semibold ${
                            portal.invitation.isExhausted
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {portal.invitation.isExhausted
                            ? t.portal.statusExhausted
                            : t.portal.statusActive}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
