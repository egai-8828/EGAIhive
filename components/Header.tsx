'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Globe, Hexagon, Menu, X } from 'lucide-react';
import { useApp } from './Providers';

export function Header() {
  const { t, toggleLocale, userToken, locale } = useApp();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryHref = userToken ? '/workspace' : '/signup';
  const primaryLabel = userToken ? (locale === 'ar' ? 'مساحة Electron' : 'Electron Workspace') : (locale === 'ar' ? 'إنشاء حساب' : 'Create account');

  const isHome = pathname === '/';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#050811]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          <Hexagon className="h-5 w-5 text-blue-500" strokeWidth={1.85} aria-hidden="true" />
          <span>EGEI</span>
        </Link>

        {/* Zone 2: Concise single-line text links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          <Link
            href="/"
            className={`transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0 ${
              isHome ? 'text-white' : ''
            }`}
          >
            {t.nav.home}
          </Link>
          <Link
            href="/#about"
            className="transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0"
          >
            {t.nav.about}
          </Link>
          <Link
            href="/#contact"
            className="transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0"
          >
            {t.nav.contact}
          </Link>
          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>{t.nav.switchLang}</span>
          </button>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href={primaryHref}
            className="hidden md:inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            {primaryLabel}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-900 hover:text-white md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800/80 bg-[#070B16] px-4 py-4 md:hidden">
          <nav aria-label="Mobile Primary" className="flex flex-col gap-2">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-900"
            >
              {t.nav.home}
            </Link>
            <Link
              href="/#about"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-900"
            >
              {t.nav.about}
            </Link>
            <Link
              href="/#contact"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-900"
            >
              {t.nav.contact}
            </Link>
            <button
              type="button"
              onClick={() => {
                toggleLocale();
                setMobileOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-start text-sm font-medium text-slate-200 hover:bg-slate-900"
            >
              <Globe className="h-4 w-4 text-slate-400" aria-hidden="true" />
              <span>{t.nav.switchLang}</span>
            </button>
            <Link
              href={primaryHref}
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              {primaryLabel}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
