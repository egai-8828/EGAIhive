'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  CheckCircle2,
  Eye,
  Lock,
  LogOut,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { useApp } from '@/components/Providers';
import { AccountStatus } from '@/lib/domain';

interface AdminUserRow {
  id: string;
  fullName: string;
  countryCode: string;
  countryName: string;
  phoneE164: string;
  email: string | null;
  status: AccountStatus;
  invitedByName: string | null;
  selectedIntegrations: string[];
  createdAt: string;
  activatedAt: string | null;
}

interface AdminInvitationRow {
  id: string;
  code: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  usedCount: number;
  maxUses: number;
  remaining: number;
  isExhausted: boolean;
  status: 'active' | 'exhausted';
  createdAt: string;
}

interface AdminOverviewData {
  users: AdminUserRow[];
  invitations: AdminInvitationRow[];
  counts: {
    total: number;
    pending_reservation: number;
    verified_reservation: number;
    activated: number;
    suspended: number;
  };
}

export default function AdminDashboardPage() {
  const { t, adminToken, adminProfile, setAdminSession } = useApp();

  const [authMode, setAuthMode] = useState<
    'loading' | 'env_passcode' | 'claimed_admin' | 'setup_required'
  >('loading');

  // Auth inputs
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<'users' | 'invitations'>('users');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);

  const isLoadingOverview =
    loadingData || (Boolean(adminToken) && overview === null && dataError === null);

  useEffect(() => {
    let cancelled = false;
    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/admin/auth/status');
        const data = (await res.json()) as {
          mode: 'env_passcode' | 'claimed_admin' | 'setup_required';
        };
        if (!cancelled) {
          setAuthMode(data.mode);
        }
      } catch {
        if (!cancelled) {
          setAuthMode('claimed_admin');
        }
      }
    }
    checkAuthStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchOverview = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);

      const res = await fetch(`/api/admin/overview?${qs.toString()}`, {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setAdminSession(null, null);
        }
        setDataError(data.error || 'Failed to load admin overview.');
        return;
      }
      setOverview(data);
    } catch {
      setDataError('Network error loading admin data.');
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, search, statusFilter, setAdminSession]);

  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter !== 'all') qs.set('status', statusFilter);

    fetch(`/api/admin/overview?${qs.toString()}`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            setAdminSession(null, null);
          }
          setDataError(data.error || 'Failed to load admin overview.');
          return;
        }
        setOverview(data);
        setDataError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setDataError('Network error loading admin data.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [adminToken, search, statusFilter, setAdminSession]);

  async function handleSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Admin setup failed.');
        return;
      }
      setAdminSession(data.token, data.admin);
      setPassword('');
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authMode === 'env_passcode' ? undefined : email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setAdminSession(data.token, data.admin);
      setPassword('');
    } catch {
      setAuthError('Network error signing in.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleUpdateUserStatus(
    userId: string,
    nextStatus: 'activated' | 'suspended'
  ) {
    if (!adminToken) return;
    setMutatingUserId(userId);
    setDataError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDataError(data.error || 'Unable to update account status.');
        return;
      }
      if (selectedUser && selectedUser.id === userId) {
        setSelectedUser({ ...selectedUser, status: data.user.status });
      }
      await fetchOverview();
    } catch {
      setDataError('Network error updating status.');
    } finally {
      setMutatingUserId(null);
    }
  }

  function renderStatusCell(status: AccountStatus) {
    switch (status) {
      case 'activated':
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{status}</span>
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-rose-400">
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{status}</span>
          </span>
        );
      case 'verified_reservation':
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-blue-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{status}</span>
          </span>
        );
      default:
        return (
          <span className="font-mono text-xs font-medium text-amber-400">
            {status}
          </span>
        );
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050811] text-slate-100">
      <Header />
      {adminToken && (
        <div className="border-b border-slate-800 bg-[#080d18] px-4 py-3 text-right">
          <Link href="/admin/integrations" className="text-sm font-medium text-blue-300 hover:text-blue-200">
            Manage integrations →
          </Link>
        </div>
      )}

      <main className="flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {!adminToken && (
            <div className="mx-auto max-w-md rounded-2xl border border-slate-800/90 bg-[#0B1120] p-6 sm:p-8">
              {authMode === 'loading' && (
                <div className="space-y-4 py-4">
                  <div className="h-7 w-48 animate-pulse rounded bg-slate-800" />
                  <div className="h-28 animate-pulse rounded-lg bg-slate-800/50" />
                </div>
              )}

              {authMode === 'setup_required' && (
                <form onSubmit={handleSetupSubmit} className="space-y-5">
                  <div className="flex items-center gap-2.5 text-blue-400">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                    <h1 className="text-xl font-semibold text-white">
                      {t.admin.setupTitle}
                    </h1>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-400">
                    {t.admin.setupSubtitle}
                  </p>

                  <div>
                    <label
                      htmlFor="admin-setup-name"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.admin.nameLabel}
                    </label>
                    <input
                      id="admin-setup-name"
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Portal Administrator"
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-setup-email"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.admin.emailLabel}
                    </label>
                    <input
                      id="admin-setup-email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@egaihive.com"
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-setup-password"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.admin.passwordLabel}
                    </label>
                    <input
                      id="admin-setup-password"
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-300"
                    >
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                  >
                    {t.admin.setupBtn}
                  </button>
                </form>
              )}

              {(authMode === 'claimed_admin' || authMode === 'env_passcode') && (
                <form onSubmit={handleLoginSubmit} className="space-y-5">
                  <div className="flex items-center gap-2.5 text-blue-400">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                    <h1 className="text-xl font-semibold text-white">
                      {t.admin.loginTitle}
                    </h1>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-400">
                    {authMode === 'env_passcode'
                      ? t.admin.loginEnvSubtitle
                      : t.admin.loginSubtitle}
                  </p>

                  {authMode === 'claimed_admin' && (
                    <div>
                      <label
                        htmlFor="admin-login-email"
                        className="mb-1.5 block text-sm font-medium text-slate-200"
                      >
                        {t.admin.emailLabel}
                      </label>
                      <input
                        id="admin-login-email"
                        type="email"
                        dir="ltr"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@egaihive.com"
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-login-password"
                      className="mb-1.5 block text-sm font-medium text-slate-200"
                    >
                      {t.admin.passwordLabel}
                    </label>
                    <input
                      id="admin-login-password"
                      type="password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-300"
                    >
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                  >
                    {t.admin.signInBtn}
                  </button>
                </form>
              )}
            </div>
          )}

          {adminToken && (
            <div className="space-y-8">
              {/* Header Strip */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-6 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    {t.admin.title}
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-400">{t.admin.subtitle}</p>
                  {adminProfile && (
                    <p className="mt-2 text-xs text-slate-500">
                      {adminProfile.name} · {adminProfile.email}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setAdminSession(null, null)}
                  className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-900 hover:text-white whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>

              {/* Summary Strip */}
              {overview && (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-800/80 bg-[#0A101F] p-4">
                    <p className="text-xs text-slate-400">Total Accounts</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                      {overview.counts.total}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#0A101F] p-4">
                    <p className="text-xs text-slate-400">Verified Reservations</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
                      {overview.counts.verified_reservation}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#0A101F] p-4">
                    <p className="text-xs text-slate-400">Activated</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
                      {overview.counts.activated}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#0A101F] p-4">
                    <p className="text-xs text-slate-400">Suspended</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-rose-400 tabular-nums">
                      {overview.counts.suspended}
                    </p>
                  </div>
                </div>
              )}

              {/* Segmented Tabs + Search/Filter */}
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="inline-flex items-center gap-1 self-start rounded-lg border border-slate-800 bg-[#090E1B] p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === 'users'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.admin.usersTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('invitations')}
                    className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === 'invitations'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.admin.invitationsTab}
                  </button>
                </div>

                {activeTab === 'users' && (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t.admin.searchPlaceholder}
                        aria-label={t.admin.searchPlaceholder}
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060B17] py-2 ps-9 pe-3.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none sm:w-64"
                      />
                    </div>

                    <select
                      aria-label="Filter by account status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="rounded-lg border border-slate-700/80 bg-[#060B17] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="all">{t.admin.filterAll}</option>
                      <option value="pending_reservation">pending_reservation</option>
                      <option value="verified_reservation">verified_reservation</option>
                      <option value="activated">activated</option>
                      <option value="suspended">suspended</option>
                    </select>
                  </div>
                )}
              </div>

              {dataError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-4 py-3 text-sm text-rose-300"
                >
                  {dataError}
                </div>
              )}

              {/* Users & Reservations Table */}
              {activeTab === 'users' && (
                <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0A101F]">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-start text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#070B16] text-xs font-medium text-slate-400">
                          <th className="px-4 py-3 text-start">{t.admin.colName}</th>
                          <th className="px-4 py-3 text-start">{t.admin.colPhone}</th>
                          <th className="px-4 py-3 text-start">{t.admin.colStatus}</th>
                          <th className="px-4 py-3 text-start">{t.admin.colRegistered}</th>
                          <th className="px-4 py-3 text-end">{t.admin.colActions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {isLoadingOverview && !overview ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                              Loading accounts...
                            </td>
                          </tr>
                        ) : overview && overview.users.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                              {t.admin.emptyUsers}
                            </td>
                          </tr>
                        ) : (
                          overview?.users.map((user) => {
                            const isBusy = mutatingUserId === user.id;
                            return (
                              <tr
                                key={user.id}
                                className="transition-colors hover:bg-slate-900/40"
                              >
                                <td className="px-4 py-3.5">
                                  <p className="font-medium text-white">{user.fullName}</p>
                                  <p className="text-xs text-slate-400">
                                    {user.email || 'No email provided'}
                                  </p>
                                </td>
                                <td className="px-4 py-3.5">
                                  <p dir="ltr" className="font-mono text-xs text-slate-200 tabular-nums">
                                    {user.phoneE164}
                                  </p>
                                  <p className="text-xs text-slate-400">{user.countryName}</p>
                                </td>
                                <td className="px-4 py-3.5">{renderStatusCell(user.status)}</td>
                                <td className="px-4 py-3.5 font-mono text-xs text-slate-400 tabular-nums">
                                  {new Date(user.createdAt).toLocaleDateString()}
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedUser(user)}
                                      aria-label={`View details for ${user.fullName}`}
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
                                    >
                                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>{t.admin.colDetails}</span>
                                    </button>

                                    {user.status !== 'activated' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleUpdateUserStatus(user.id, 'activated')
                                        }
                                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                                      >
                                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>{t.admin.activateBtn}</span>
                                      </button>
                                    )}

                                    {user.status !== 'suspended' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleUpdateUserStatus(user.id, 'suspended')
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/25 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-950/50 disabled:opacity-50 whitespace-nowrap"
                                      >
                                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>{t.admin.suspendBtn}</span>
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Invitations Table */}
              {activeTab === 'invitations' && (
                <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0A101F]">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-start text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#070B16] text-xs font-medium text-slate-400">
                          <th className="px-4 py-3 text-start">{t.admin.colOwner}</th>
                          <th className="px-4 py-3 text-start">{t.admin.colCode}</th>
                          <th className="px-4 py-3 text-end">{t.admin.colUsage}</th>
                          <th className="px-4 py-3 text-end">{t.admin.colRemaining}</th>
                          <th className="px-4 py-3 text-start">{t.admin.colInviteStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {overview && overview.invitations.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                              {t.admin.emptyInvites}
                            </td>
                          </tr>
                        ) : (
                          overview?.invitations.map((inv) => (
                            <tr
                              key={inv.id}
                              className="transition-colors hover:bg-slate-900/40"
                            >
                              <td className="px-4 py-3.5">
                                <p className="font-medium text-white">{inv.ownerName}</p>
                                <p dir="ltr" className="font-mono text-xs text-slate-400 tabular-nums">
                                  {inv.ownerPhone}
                                </p>
                              </td>
                              <td className="px-4 py-3.5">
                                <Link
                                  href={`/invite/${inv.code}`}
                                  dir="ltr"
                                  className="font-mono text-xs font-medium text-blue-400 hover:underline"
                                >
                                  {inv.code}
                                </Link>
                              </td>
                              <td className="px-4 py-3.5 text-end font-mono text-xs text-slate-200 tabular-nums">
                                {inv.usedCount} / {inv.maxUses}
                              </td>
                              <td className="px-4 py-3.5 text-end font-mono text-xs text-slate-200 tabular-nums">
                                {inv.remaining}
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`text-xs font-semibold ${
                                    inv.isExhausted
                                      ? 'text-amber-400'
                                      : 'text-emerald-400'
                                  }`}
                                >
                                  {inv.isExhausted
                                    ? t.admin.exhaustedLabel
                                    : t.admin.activeLabel}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Account Details Modal */}
              {selectedUser && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="account-details-title"
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                >
                  <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0B1120] p-6">
                    <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                      <div>
                        <h2
                          id="account-details-title"
                          className="text-lg font-semibold text-white"
                        >
                          {selectedUser.fullName}
                        </h2>
                        <p dir="ltr" className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                          {selectedUser.phoneE164} · {selectedUser.countryName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedUser(null)}
                        aria-label="Close account details"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <dl className="mt-5 space-y-3 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Account Status</dt>
                        <dd>{renderStatusCell(selectedUser.status)}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Email</dt>
                        <dd className="text-slate-200">
                          {selectedUser.email || 'Not provided'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Registered At</dt>
                        <dd className="font-mono text-xs text-slate-300 tabular-nums">
                          {new Date(selectedUser.createdAt).toLocaleString()}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Activated At</dt>
                        <dd className="font-mono text-xs text-slate-300 tabular-nums">
                          {selectedUser.activatedAt
                            ? new Date(selectedUser.activatedAt).toLocaleString()
                            : 'Not activated'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Invited By</dt>
                        <dd className="text-slate-200">
                          {selectedUser.invitedByName || 'Direct Reservation'}
                        </dd>
                      </div>
                      <div className="border-t border-slate-800/80 pt-3">
                        <dt className="text-slate-400">Integration Preferences</dt>
                        <dd className="mt-1.5 text-xs text-slate-300">
                          {selectedUser.selectedIntegrations.length > 0
                            ? selectedUser.selectedIntegrations.join(' · ')
                            : 'No preferences selected yet'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
