'use client';

import React from 'react';
import Link from 'next/link';
import { Hexagon } from 'lucide-react';
import { useApp } from './Providers';

export function Footer() {
  const { t } = useApp();

  return (
    <footer className="border-t border-slate-800/70 bg-[#04070F]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Hexagon className="h-4 w-4 text-blue-500" strokeWidth={1.85} aria-hidden="true" />
            <span>EGEI</span>
          </div>
          <p className="text-xs text-slate-400">{t.footer.tagline}</p>
        </div>

        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400"
        >
          <Link href="/help" className="transition-colors hover:text-slate-200 whitespace-nowrap">
            Help center
          </Link>
          <Link href="/terms" className="transition-colors hover:text-slate-200 whitespace-nowrap">
            {t.footer.terms}
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-slate-200 whitespace-nowrap">
            {t.footer.privacy}
          </Link>
          <Link href="/#contact" className="transition-colors hover:text-slate-200 whitespace-nowrap">
            {t.footer.contact}
          </Link>
          <Link href="/admin" className="transition-colors hover:text-slate-200 whitespace-nowrap">
            {t.footer.admin}
          </Link>
        </nav>

        <p className="text-xs text-slate-500">{t.footer.copyright}</p>
      </div>
    </footer>
  );
}
