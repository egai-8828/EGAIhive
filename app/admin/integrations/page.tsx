'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plug, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '@/components/Providers';

type Integration = {
  provider: string;
  displayName: string;
  description: string;
  category: string;
  enabled: boolean;
  scopes: string[];
  updatedAt: string | null;
};

export default function AdminIntegrationsPage() {
  const router = useRouter();
  const { adminToken, authReady } = useApp();
  const [items, setItems] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/integrations', {
        headers: { Authorization: `Bearer ${adminToken}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load integrations.');
      setItems(data.integrations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load integrations.');
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!authReady) return;
    if (!adminToken) {
      router.replace('/admin');
      return;
    }
    void load();
  }, [adminToken, authReady, load, router]);

  async function setEnabled(item: Integration, enabled: boolean) {
    if (!adminToken) return;
    setBusy(item.provider);
    setError('');
    try {
      const response = await fetch('/api/admin/integrations', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ provider: item.provider, enabled }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update integration.');
      setItems((current) => current.map((entry) =>
        entry.provider === item.provider ? data.integration : entry
      ));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update integration.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#070b13] px-4 py-10 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Admin dashboard
        </Link>
        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-blue-300">
              <Plug className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em]">EGEI Platform</span>
            </div>
            <h1 className="mt-2 text-3xl font-semibold">Integrations</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Control which connectors are available to Electron. Enabling a connector here
              does not connect a user's account; OAuth credentials and user consent are still required.
            </p>
          </div>
          <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-blue-400/20 bg-blue-500/5 p-4 text-sm text-blue-100">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-300" />
          <p>Provider access is server-side. Never place OAuth client secrets or access tokens in browser code or public environment variables.</p>
        </div>

        {error && <p role="alert" className="mt-5 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-300">{error}</p>}

        <section className="mt-7 space-y-3">
          {loading && items.length === 0 && <p className="text-sm text-slate-400">Loading integration catalog…</p>}
          {items.map((item) => (
            <article key={item.provider} className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0c1320] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-white">{item.displayName}</h2>
                  <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">{item.category}</span>
                  <span className={item.enabled ? 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300' : 'rounded-full bg-slate-700/40 px-2 py-0.5 text-[10px] text-slate-400'}>
                    {item.enabled ? 'Enabled for setup' : 'Disabled'}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-400">{item.description}</p>
                <p className="mt-2 text-xs text-slate-500">Provider key: {item.provider} · Requested scopes: {item.scopes.join(', ') || 'Not configured'}</p>
              </div>
              <button
                onClick={() => void setEnabled(item, !item.enabled)}
                disabled={busy === item.provider}
                className={item.enabled
                  ? 'shrink-0 rounded-lg border border-rose-500/30 px-4 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50'
                  : 'shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50'}
              >
                {busy === item.provider ? 'Saving…' : item.enabled ? 'Disable' : 'Enable'}
              </button>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
