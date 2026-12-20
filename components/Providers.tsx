'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Locale, TRANSLATIONS } from '@/lib/i18n';

interface UserSummary {
  id: string;
  fullName: string;
  phoneE164: string;
  email?: string | null;
  countryName: string;
  status: string;
}

interface AdminSummary {
  id: string;
  email: string;
  name: string;
}

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: (typeof TRANSLATIONS)['en'] | (typeof TRANSLATIONS)['ar'];
  isRtl: boolean;
  userToken: string | null;
  authReady: boolean;
  userProfile: UserSummary | null;
  setUserSession: (token: string | null, user: UserSummary | null) => void;
  adminToken: string | null;
  adminProfile: AdminSummary | null;
  setAdminSession: (token: string | null, admin: AdminSummary | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LOCALE_EVENT = 'egai-locale-change';

function subscribeLocale(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(LOCALE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(LOCALE_EVENT, callback);
  };
}

function getLocaleSnapshot(): Locale {
  try {
    const saved = window.localStorage.getItem('egai_hive_locale');
    return saved === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

function getLocaleServerSnapshot(): Locale {
  return 'en';
}

export function Providers({ children }: { children: React.ReactNode }) {
  const locale = React.useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    getLocaleServerSnapshot
  );
  const [userToken, setUserToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserSummary | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminSummary | null>(null);

  useEffect(() => {
    try {
      const token = window.sessionStorage.getItem('egei_user_token');
      const profile = window.sessionStorage.getItem('egei_user_profile');
      if (token && profile) { setUserToken(token); setUserProfile(JSON.parse(profile) as UserSummary); }
      const adminToken = window.sessionStorage.getItem('egei_admin_token');
      const adminProfile = window.sessionStorage.getItem('egei_admin_profile');
      if (adminToken && adminProfile) {
        setAdminToken(adminToken);
        setAdminProfile(JSON.parse(adminProfile) as AdminSummary);
      }
    } catch { /* Ignore unavailable session storage. */ }
    finally { setAuthReady(true); }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const setLocale = useCallback((loc: Locale) => {
    try {
      window.localStorage.setItem('egai_hive_locale', loc);
    } catch {
      // Ignore storage access failures
    }
    window.dispatchEvent(new Event(LOCALE_EVENT));
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'ar' : 'en');
  }, [locale, setLocale]);

  const setUserSession = useCallback(
    (token: string | null, user: UserSummary | null) => {
      setUserToken(token);
      setUserProfile(user);
      try {
        if (token && user) {
          window.sessionStorage.setItem('egei_user_token', token);
          window.sessionStorage.setItem('egei_user_profile', JSON.stringify(user));
        } else {
          window.sessionStorage.removeItem('egei_user_token');
          window.sessionStorage.removeItem('egei_user_profile');
        }
      } catch { /* Ignore unavailable session storage. */ }
    },
    []
  );

  const setAdminSession = useCallback(
    (token: string | null, admin: AdminSummary | null) => {
      setAdminToken(token);
      setAdminProfile(admin);
      try {
        if (token && admin) {
          window.sessionStorage.setItem('egei_admin_token', token);
          window.sessionStorage.setItem('egei_admin_profile', JSON.stringify(admin));
        } else {
          window.sessionStorage.removeItem('egei_admin_token');
          window.sessionStorage.removeItem('egei_admin_profile');
        }
      } catch { /* Ignore unavailable session storage. */ }
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        locale,
        setLocale,
        toggleLocale,
        t: TRANSLATIONS[locale],
        isRtl: locale === 'ar',
        userToken,
        authReady,
        userProfile,
        setUserSession,
        adminToken,
        adminProfile,
        setAdminSession,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside Providers');
  }
  return ctx;
}
