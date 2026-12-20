'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, UserRound, SlidersHorizontal, Puzzle, Shield, Database, Globe, Sun, Moon, LogOut, Download, Trash2, Save, CheckCircle2, Mail, KeyRound } from 'lucide-react';
import { useApp } from '@/components/Providers';

type Section = 'general' | 'personalization' | 'apps' | 'data' | 'security' | 'account';
type Preferences = { nickname: string; username: string; occupation: string; about: string; know: string; response: string; theme: 'dark' | 'light' };
const PREFS_KEY = 'egei_account_preferences_v1';
const CHAT_KEY = 'electron_chat_history_v1';
const providers = [
  ['Gmail', 'Email search, summaries and drafts'],
  ['Google Calendar', 'Events and scheduling'],
  ['Google Drive', 'Search and work with files'],
  ['Microsoft Outlook', 'Email and calendar'],
  ['Slack', 'Team conversations'],
  ['Notion', 'Workspace pages and knowledge'],
  ['GitHub', 'Repositories, issues and pull requests'],
];

export default function SettingsPage() {
  const router = useRouter();
  const { userToken, userProfile, authReady, setUserSession, locale, toggleLocale } = useApp();
  const ar = locale === 'ar';
  const prefsStorageKey = userProfile?.id ? PREFS_KEY + '_' + userProfile.id : PREFS_KEY;
  const chatStorageKey = userProfile?.id ? CHAT_KEY + '_' + userProfile.id : CHAT_KEY;
  const [section, setSection] = useState<Section>('general');
  const [saved, setSaved] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [prefs, setPrefs] = useState<Preferences>({ nickname: '', username: '', occupation: '', about: '', know: '', response: '', theme: 'dark' });

  useEffect(() => {
    if (!authReady) return;
    if (!userToken) router.replace('/login');
  }, [authReady, userToken, router]);

  useEffect(() => {
    if (!authReady || !userToken) return;
    let live = true;
    fetch('/api/account/settings', { headers: { Authorization: 'Bearer ' + userToken } })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load account settings');
        if (!live) return;
        setProfileName(data.profile.fullName || '');
        setPrefs(p => ({ ...p, ...(data.preferences || {}), username: data.profile.username || '' }));
        localStorage.setItem(prefsStorageKey, JSON.stringify({ ...data.preferences, username: data.profile.username || '' }));
      })
      .catch(() => {
        try { const raw = localStorage.getItem(prefsStorageKey); if (raw && live) setPrefs(p => ({ ...p, ...JSON.parse(raw) })); } catch { /* Ignore invalid local preferences. */ }
        if (live && userProfile?.fullName) setProfileName(userProfile.fullName);
      });
    return () => { live = false; };
  }, [authReady, userToken, userProfile]);

  const update = (key: keyof Preferences, value: string) => {
    setPrefs(p => ({ ...p, [key]: value } as Preferences));
    setSaved(false);
  };
  const save = async () => {
    if (!userToken) return;
    setSaving(true);
    setSaved(false);
    try {
      const response = await fetch('/api/account/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + userToken },
        body: JSON.stringify({ fullName: profileName, username: prefs.username, preferences: prefs }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save settings');
      setProfileName(data.profile.fullName || profileName);
      setPrefs(p => ({ ...p, ...(data.preferences || {}), username: data.profile.username || '' }));
      localStorage.setItem(prefsStorageKey, JSON.stringify({ ...data.preferences, username: data.profile.username || '' }));
      if (userProfile) setUserSession(userToken, { ...userProfile, fullName: data.profile.fullName });
      setSaved(true);
    } catch (error) {
      setSaved(false);
      window.alert(error instanceof Error ? error.message : 'Unable to save settings');
    } finally { setSaving(false); }
  };
  const deleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE' || !deletePassword) return;
    if (!window.confirm(ar ? 'هذا الإجراء نهائي وسيحذف حسابك وبياناتك. هل تريد المتابعة؟' : 'This permanently deletes your account and its data. Continue?')) return;
    try {
      const response = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + userToken },
        body: JSON.stringify({ password: deletePassword, confirmation: deleteConfirmation }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete account');
      setUserSession(null, null);
      router.replace('/');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to delete account');
    }
  };
  const changePassword = async () => {
    setPasswordMessage('');
    try {
      const response = await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + userToken },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to change password');
      setCurrentPassword(''); setNewPassword('');
      setPasswordMessage(ar ? 'تم تغيير كلمة المرور بنجاح.' : 'Password changed successfully.');
    } catch (error) {
      setPasswordMessage(error instanceof Error ? error.message : 'Unable to change password');
    }
  };
  const signOut = () => {
    setUserSession(null, null);
    router.push('/');
  };
  const exportData = async () => {
    try {
      const response = await fetch('/api/account/export', { headers: { Authorization: 'Bearer ' + userToken } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to export data');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'egei-account-export.json';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to export data');
    }
  };
  const clearChats = async () => {
    if (!window.confirm(ar ? 'هل تريد حذف سجل المحادثات من حسابك وكل أجهزتك؟' : 'Delete all conversations from your account and all devices?')) return;
    try {
      const response = await fetch('/api/conversations', { method: 'DELETE', headers: { Authorization: 'Bearer ' + userToken } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to clear chat history');
      localStorage.removeItem(chatStorageKey);
      window.dispatchEvent(new CustomEvent('egei-chat-history-cleared'));
      window.alert(ar ? 'تم حذف سجل المحادثات من الحساب.' : 'Conversation history was deleted from your account.');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to clear chat history');
    }
  };

  const nav: { id: Section; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: ar ? 'عام' : 'General', icon: <SlidersHorizontal size={17}/> },
    { id: 'personalization', label: ar ? 'التخصيص' : 'Personalization', icon: <UserRound size={17}/> },
    { id: 'apps', label: ar ? 'التطبيقات والتكاملات' : 'Apps & integrations', icon: <Puzzle size={17}/> },
    { id: 'data', label: ar ? 'البيانات والخصوصية' : 'Data controls', icon: <Database size={17}/> },
    { id: 'security', label: ar ? 'الأمان' : 'Security', icon: <Shield size={17}/> },
    { id: 'account', label: ar ? 'الحساب' : 'Account', icon: <KeyRound size={17}/> },
  ];
  const title = nav.find(n => n.id === section)?.label || 'Settings';
  const inputClass = 'mt-2 w-full rounded-xl border border-white/10 bg-[#171717] px-3 py-3 text-sm text-white outline-none focus:border-blue-500';
  const labelClass = 'block text-sm font-medium text-[#e5e5e5]';

  return (
    <div className="min-h-screen bg-[#212121] text-[#ececec]" dir={ar ? 'rtl' : 'ltr'}>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/10 bg-[#212121]/95 px-4 backdrop-blur md:px-8">
        <Link href="/workspace" className="rounded-lg p-2 hover:bg-white/10" aria-label={ar ? 'العودة' : 'Back to chat'}><ArrowLeft size={19}/></Link>
        <span className="text-sm font-semibold">EGEI</span><span className="text-sm text-white/40">/</span><span className="text-sm">{ar ? 'الإعدادات' : 'Settings'}</span>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[230px_minmax(0,1fr)] md:px-8">
        <aside>
          <h1 className="mb-5 text-xl font-semibold">{ar ? 'الإعدادات' : 'Settings'}</h1>
          <nav className="space-y-1">
            {nav.map(item => <button key={item.id} onClick={() => setSection(item.id)} className={'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-start text-sm transition ' + (section === item.id ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white')}>{item.icon}<span>{item.label}</span></button>)}
          </nav>
          <div className="mt-8 border-t border-white/10 pt-4"><button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-red-300 hover:bg-red-500/10"><LogOut size={17}/>{ar ? 'تسجيل الخروج' : 'Log out'}</button></div>
        </aside>

        <main className="min-w-0">
          <div className="mb-6 border-b border-white/10 pb-5"><h2 className="text-2xl font-semibold">{title}</h2><p className="mt-2 text-sm text-white/50">{ar ? 'تحكم في حسابك وتجربة استخدام EGEI.' : 'Manage your EGEI account and experience.'}</p></div>

          {section === 'general' && <div className="space-y-5">
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'المظهر' : 'Appearance'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'اختر المظهر المفضل للواجهة.' : 'Choose how EGEI looks on this device.'}</p><div className="mt-4 flex gap-3"><button onClick={() => update('theme','dark')} className={'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ' + (prefs.theme === 'dark' ? 'border-blue-400 bg-blue-500/10' : 'border-white/10')}><Moon size={17}/>Dark</button><button onClick={() => update('theme','light')} className={'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ' + (prefs.theme === 'light' ? 'border-blue-400 bg-blue-500/10' : 'border-white/10')}><Sun size={17}/>Light</button></div></section>
            <section className="rounded-2xl border border-white/10 p-5"><div className="flex items-center gap-2"><Globe size={18}/><h3 className="font-medium">{ar ? 'لغة الواجهة' : 'Interface language'}</h3></div><p className="mt-1 text-sm text-white/50">{ar ? 'لغة القوائم والأزرار.' : 'Language used across menus and controls.'}</p><button onClick={toggleLocale} className="mt-4 rounded-xl border border-white/15 px-4 py-2.5 text-sm hover:bg-white/5">{ar ? 'Switch to English' : 'التبديل إلى العربية'}</button></section>
          </div>}

          {section === 'personalization' && <div className="space-y-5">
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'معلومات عنك' : 'About you'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'معلومات اختيارية تساعد Electron على فهم سياقك.' : 'Optional context that helps Electron tailor its responses.'}</p>
              <label className={labelClass + ' mt-5'}>{ar ? 'الاسم المفضل' : 'Nickname'}<input className={inputClass} value={prefs.nickname} onChange={e => update('nickname',e.target.value)} placeholder={ar ? 'كيف تحب أن نناديك؟' : 'What should Electron call you?'}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'المهنة' : 'Occupation'}<input className={inputClass} value={prefs.occupation} onChange={e => update('occupation',e.target.value)} placeholder={ar ? 'مثال: مهندس' : 'e.g. Engineer'}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'معلومات إضافية' : 'More about you'}<textarea className={inputClass + ' min-h-28'} value={prefs.about} onChange={e => update('about',e.target.value)} placeholder={ar ? 'اهتماماتك وأهدافك وسياق عملك...' : 'Your interests, goals and useful context...'}/></label>
            </section>
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'التعليمات المخصصة' : 'Custom instructions'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'حدد ما يجب أن يعرفه Electron وكيف تريد منه الرد.' : 'Tell Electron what it should know and how it should respond.'}</p>
              <label className={labelClass + ' mt-5'}>{ar ? 'ماذا يجب أن يعرف عنك؟' : 'What should Electron know about you?'}<textarea className={inputClass + ' min-h-28'} value={prefs.know} onChange={e => update('know',e.target.value)} placeholder={ar ? 'السياق الذي تريد استخدامه في المحادثات...' : 'Context you want it to consider...'}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'كيف تريد أن يرد؟' : 'How should Electron respond?'}<textarea className={inputClass + ' min-h-28'} value={prefs.response} onChange={e => update('response',e.target.value)} placeholder={ar ? 'اللغة، النبرة، مستوى التفصيل...' : 'Tone, language, level of detail...'}/></label>
            </section>
            <p className="text-xs text-amber-200/70">{ar ? 'يتم حفظ التفضيلات في حسابك. وسيطبق Electron التعليمات المخصصة عند ربط النموذج.' : 'Preferences are saved to your account. Electron will apply custom instructions when model inference is connected.'}</p>
          </div>}

          {section === 'apps' && <div className="space-y-4">
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'التطبيقات المتاحة للربط' : 'Available integrations'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'اربط خدماتك بعد تجهيز OAuth والصلاحيات الآمنة.' : 'Connect services after secure OAuth and permission flows are implemented.'}</p>
              <div className="mt-4 divide-y divide-white/10">{providers.map(([name,desc]) => <div key={name} className="flex items-center gap-3 py-4"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5"><Puzzle size={18}/></div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{name}</div><div className="mt-1 text-xs text-white/45">{desc}</div></div><span className="rounded-full bg-amber-500/10 px-3 py-1 text-[11px] text-amber-300">{ar ? 'غير متصل' : 'Not connected'}</span></div>)}</div>
            </section>
            <p className="text-xs text-white/45">{ar ? 'لن نطلب منك كلمات مرور خدماتك هنا. الربط الحقيقي سيتم عبر صفحات OAuth الرسمية لكل مزود.' : 'EGEI will never ask for third-party passwords here. Real connections will use each provider’s official OAuth flow.'}</p>
          </div>}

          {section === 'data' && <div className="space-y-4">
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'تصدير بياناتك' : 'Export your data'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'نزّل نسخة من بيانات الحساب والتفضيلات وسجل المحادثات المحفوظ.' : 'Download a copy of your account profile, preferences and saved conversations.'}</p><button onClick={exportData} className="mt-4 flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm hover:bg-white/5"><Download size={16}/>{ar ? 'تصدير البيانات' : 'Export data'}</button></section>
            <section className="rounded-2xl border border-red-500/20 p-5"><h3 className="font-medium">{ar ? 'حذف سجل المحادثات' : 'Clear chat history'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'يحذف سجل المحادثات من حسابك على جميع الأجهزة.' : 'Permanently deletes your account conversation history across devices.'}</p><button onClick={clearChats} className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10"><Trash2 size={16}/>{ar ? 'مسح المحادثات' : 'Clear conversations'}</button></section>
            <p className="text-xs text-amber-200/70">{ar ? 'إدارة البيانات على الخادم، طلب حذف الحساب، وروابط المشاركة لم تُنفذ بعد.' : 'Server-side data controls, account deletion requests and shared-link management are not implemented yet.'}</p>
          </div>}

          {section === 'security' && <div className="space-y-4">
            <section className="rounded-2xl border border-white/10 p-5">
              <h3 className="font-medium">{ar ? 'تغيير كلمة المرور' : 'Change password'}</h3>
              <label className={labelClass + ' mt-4'}>{ar ? 'كلمة المرور الحالية' : 'Current password'}<input type="password" autoComplete="current-password" className={inputClass} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'كلمة المرور الجديدة' : 'New password'}<input type="password" autoComplete="new-password" minLength={8} className={inputClass} value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label>
              <button onClick={changePassword} disabled={!currentPassword || newPassword.length < 8} className="mt-4 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-40">{ar ? 'تحديث كلمة المرور' : 'Update password'}</button>
              {passwordMessage && <p role="status" className="mt-3 text-sm text-white/70">{passwordMessage}</p>}
            </section>
            <section className="rounded-2xl border border-white/10 p-5"><div className="flex items-center gap-3"><Shield size={20}/><div><h3 className="font-medium">{ar ? 'حماية الحساب' : 'Account security'}</h3><p className="mt-1 text-sm text-white/50">{ar ? 'جلسة الدخول الحالية محفوظة في تخزين الجلسة بالمتصفح.' : 'Your current sign-in is stored in this browser session.'}</p></div></div><div className="mt-4 rounded-xl bg-white/5 p-3 text-sm text-white/60">{ar ? 'التحقق بخطوتين وإدارة الجلسات النشطة غير متاحين حتى تجهيز خدمة تحقق آمنة.' : 'Two-factor authentication and active-session management are not available until a secure identity service is configured.'}</div><button onClick={signOut} className="mt-4 rounded-xl border border-red-500/30 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10">{ar ? 'تسجيل الخروج من هذا الجهاز' : 'Sign out on this device'}</button></section>
          </div>}

          {section === 'account' && <div className="space-y-4">
            <section className="rounded-2xl border border-white/10 p-5"><h3 className="font-medium">{ar ? 'ملف الحساب' : 'Account profile'}</h3><div className="mt-5 flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600 text-xl font-semibold">{(profileName || userProfile?.fullName || 'E').slice(0,1).toUpperCase()}</div><div><div className="font-medium">{profileName || userProfile?.fullName || 'EGEI user'}</div><div className="mt-1 text-xs text-white/45">{userProfile?.email || '—'}</div></div></div>
              <label className={labelClass + ' mt-5'}>{ar ? 'الاسم الظاهر' : 'Display name'}<input className={inputClass} value={profileName} onChange={e => { setProfileName(e.target.value); setSaved(false); }} placeholder={userProfile?.fullName || ''}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'اسم المستخدم' : 'Username'}<input className={inputClass} value={prefs.username} onChange={e => update('username',e.target.value)} placeholder="username"/></label>
              <div className="mt-4 rounded-xl bg-white/5 p-3"><div className="flex items-center gap-2 text-sm"><Mail size={15}/>{ar ? 'البريد الإلكتروني' : 'Email address'}</div><p className="mt-1 text-sm text-white/50">{userProfile?.email || '—'}</p></div>
              <p className="mt-3 text-xs text-amber-200/70">{ar ? 'يتم حفظ الاسم واسم المستخدم ضمن بيانات حسابك.' : 'Your display name and username are saved to your account.'}</p>
            </section>
            <section className="rounded-2xl border border-red-500/30 p-5">
              <h3 className="font-medium text-red-300">{ar ? 'حذف الحساب نهائيًا' : 'Delete account permanently'}</h3>
              <p className="mt-2 text-sm text-white/55">{ar ? 'سيتم حذف ملفك الشخصي وإعداداتك وسجل محادثاتك والبيانات المرتبطة بحسابك. لا يمكن التراجع عن هذا الإجراء.' : 'Your profile, settings, conversation history and account-linked records will be deleted. This action cannot be undone.'}</p>
              <label className={labelClass + ' mt-4'}>{ar ? 'كلمة المرور للتأكيد' : 'Confirm with your password'}<input type="password" autoComplete="current-password" className={inputClass} value={deletePassword} onChange={e => setDeletePassword(e.target.value)}/></label>
              <label className={labelClass + ' mt-4'}>{ar ? 'اكتب DELETE للتأكيد' : 'Type DELETE to confirm'}<input className={inputClass} value={deleteConfirmation} onChange={e => setDeleteConfirmation(e.target.value)} placeholder="DELETE"/></label>
              <button onClick={deleteAccount} disabled={!deletePassword || deleteConfirmation !== 'DELETE'} className="mt-4 rounded-xl border border-red-500/40 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-40">{ar ? 'حذف حسابي نهائيًا' : 'Delete my account'}</button>
            </section>
          </div>}

          <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5">
            <span className="text-xs text-white/45">{saved ? <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 size={14}/>{ar ? 'تم الحفظ في حسابك' : 'Saved to your account'}</span> : (ar ? 'احفظ التغييرات قبل مغادرة الصفحة' : 'Save changes before leaving this page')}</span>
            <button onClick={save} disabled={saving} className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-white/85"><Save size={16}/>{saving ? (ar ? 'جارٍ الحفظ...' : 'Saving...') : (ar ? 'حفظ التغييرات' : 'Save changes')}</button>
          </div>
        </main>
      </div>
    </div>
  );
}
