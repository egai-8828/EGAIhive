'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity, Archive, ArrowDown, ArrowUp, AudioLines, Bot, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, Code2, Copy, File, FileText, Globe2,
  History, Image as ImageIcon, Languages, Link2, Menu, MessageSquare, MoreHorizontal,
  Paperclip, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, SquarePen,
  Sun, Moon, ThumbsDown, ThumbsUp, Trash2, Upload, X, Zap, LogOut, PanelLeftClose,
  PanelLeftOpen, Plug, ExternalLink, Command, CircleAlert
} from 'lucide-react';
import { useApp } from '@/components/Providers';

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; createdAt: number };
type Chat = { id: string; title: string; updatedAt: number; messages: ChatMessage[] };
type Plugin = { id: string; name: string; detail: string; icon: string; category: string };

const STORAGE_KEY = 'electron_chat_history_v1';
const PLUGINS: Plugin[] = [
  { id: 'gmail', name: 'Gmail', detail: 'Search, summarize and draft email', icon: '✉️', category: 'Google' },
  { id: 'calendar', name: 'Google Calendar', detail: 'Find events and manage schedules', icon: '📅', category: 'Google' },
  { id: 'drive', name: 'Google Drive', detail: 'Search and understand your files', icon: '🗂️', category: 'Google' },
  { id: 'outlook', name: 'Microsoft Outlook', detail: 'Work with mail and calendar', icon: '📨', category: 'Microsoft' },
  { id: 'slack', name: 'Slack', detail: 'Search team conversations', icon: '💬', category: 'Work' },
  { id: 'notion', name: 'Notion', detail: 'Find and organize workspace pages', icon: '◻️', category: 'Work' },
  { id: 'github', name: 'GitHub', detail: 'Explore repositories and issues', icon: '⌘', category: 'Developer' },
];

const makeChat = (): Chat => ({ id: crypto.randomUUID(), title: 'New chat', updatedAt: Date.now(), messages: [] });

export default function WorkspacePage() {
  const router = useRouter();
  const { userToken, userProfile, setUserSession, locale, authReady, toggleLocale } = useApp();
  const ar = locale === 'ar';
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState('');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pluginOpen, setPluginOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [dark, setDark] = useState(true);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [pluginQuery, setPluginQuery] = useState('');
  const [enabledPlugins, setEnabledPlugins] = useState<string[]>([]);
  const [copied, setCopied] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const activeChat = chats.find(c => c.id === activeId) || null;

  useEffect(() => {
    if (!authReady) return;
    if (!userToken) { router.replace('/login'); return; }
    let live = true;
    fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + userToken } })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Session expired'); if (live) setName(d.user.fullName); })
      .catch(() => { if (live) { setUserSession(null, null); router.replace('/login'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [authReady, userToken, router, setUserSession]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Chat[];
        if (Array.isArray(parsed) && parsed.length) { setChats(parsed); setActiveId(parsed[0].id); return; }
      }
    } catch { /* Ignore invalid local history. */ }
    const first = makeChat();
    setChats([first]);
    setActiveId(first.id);
  }, []);

  useEffect(() => {
    if (chats.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
  }, [chats]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3200);
  }, []);

  const newChat = () => {
    const chat = makeChat();
    setChats(prev => [chat, ...prev]);
    setActiveId(chat.id);
    setInput('');
    setAttachments([]);
    setMobileSidebar(false);
    textareaRef.current?.focus();
  };

  const sendMessage = () => {
    const text = input.trim();
    if (!text && !attachments.length) return;
    if (!activeChat) { newChat(); return; }
    const attachmentText = attachments.length ? '\n\n' + (ar ? 'المرفقات: ' : 'Attachments: ') + attachments.map(f => f.name).join(', ') : '';
    const message: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text + attachmentText, createdAt: Date.now() };
    setChats(prev => prev.map(c => c.id === activeId ? {
      ...c,
      title: c.messages.length ? c.title : (text.slice(0, 42) || (ar ? 'مرفقات جديدة' : 'New attachments')),
      updatedAt: Date.now(),
      messages: [...c.messages, message]
    } : c));
    setInput('');
    setAttachments([]);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    notify(ar ? 'تم حفظ رسالتك محليًا. نموذج Electron غير متصل بعد.' : 'Message saved locally. Electron model is not connected yet.');
  };

  const deleteChat = (id: string) => {
    const remaining = chats.filter(c => c.id !== id);
    if (remaining.length) { setChats(remaining); if (activeId === id) setActiveId(remaining[0].id); }
    else { const next = makeChat(); setChats([next]); setActiveId(next.id); }
  };

  const copyText = async (text: string, id: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(id); window.setTimeout(() => setCopied(''), 1600); }
    catch { notify(ar ? 'تعذر النسخ من المتصفح.' : 'Clipboard access was blocked by the browser.'); }
  };

  const signOut = () => { setUserSession(null, null); router.push('/'); };
  const filteredChats = useMemo(() => chats.filter(c => c.title.toLowerCase().includes(search.toLowerCase())), [chats, search]);
  const filteredPlugins = useMemo(() => PLUGINS.filter(p => (p.name + ' ' + p.category).toLowerCase().includes(pluginQuery.toLowerCase())), [pluginQuery]);
  const isEmpty = !activeChat?.messages.length;
  const surface = dark ? 'bg-[#212121] text-[#ececec]' : 'bg-[#f7f7f8] text-[#242424]';
  const sidebar = dark ? 'bg-[#171717] border-[#2c2c2c]' : 'bg-[#eeeeef] border-[#dddddf]';
  const subtle = dark ? 'text-[#a1a1aa]' : 'text-[#68686f]';
  const border = dark ? 'border-[#343434]' : 'border-[#dedee2]';

  return (
    <div className={\`flex h-[100dvh] w-full overflow-hidden \${surface}\`} dir={ar ? 'rtl' : 'ltr'}>
      {mobileSidebar && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMobileSidebar(false)} />}
      <aside className={\`\${sidebar} \${mobileSidebar ? 'fixed inset-y-0 z-40 flex w-[280px]' : sidebarOpen ? 'hidden w-[268px] md:flex' : 'hidden w-0'} shrink-0 flex-col border-e transition-all duration-200\`}>
        <div className="flex h-14 items-center justify-between px-3">
          <button onClick={() => setSidebarOpen(false)} className="rounded-lg p-2 hover:bg-white/10" title={ar ? 'إخفاء القائمة' : 'Close sidebar'}><PanelLeftClose size={19}/></button>
          <button onClick={() => setSearch(v => v ? '' : ' ')} className="rounded-lg p-2 hover:bg-white/10" title={ar ? 'بحث' : 'Search'}><Search size={19}/></button>
        </div>
        <div className="px-3 pb-3">
          <button onClick={newChat} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-white/10">
            <SquarePen size={18}/><span>{ar ? 'محادثة جديدة' : 'New chat'}</span><span className="ms-auto text-xs opacity-40">⌘ K</span>
          </button>
          <button onClick={() => setPluginOpen(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-white/10">
            <Plug size={18}/><span>{ar ? 'المكونات الإضافية' : 'Explore integrations'}</span>
          </button>
          <button onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm hover:bg-white/10">
            <Settings2 size={18}/><span>{ar ? 'الإعدادات' : 'Settings'}</span>
          </button>
        </div>
        <div className="px-4 pb-2 pt-3 text-xs font-semibold \${subtle}">{ar ? 'الأخيرة' : 'Your chats'}</div>
        <div className="px-3 pb-2">
          <div className={\`flex items-center gap-2 rounded-lg border \${border} px-2.5 py-2\`}>
            <Search size={15} className={subtle}/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder={ar ? 'ابحث في المحادثات' : 'Search chats'} className="w-full bg-transparent text-xs outline-none placeholder:opacity-50"/>
            {search && <button onClick={() => setSearch('')}><X size={14}/></button>}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2">
          {filteredChats.length ? filteredChats.map(chat => (
            <div key={chat.id} className={\`group flex items-center gap-1 rounded-lg \${activeId === chat.id ? 'bg-white/10' : 'hover:bg-white/5'}\`}>
              <button onClick={() => { setActiveId(chat.id); setMobileSidebar(false); }} className="min-w-0 flex-1 truncate px-3 py-2.5 text-start text-[13px]">{chat.title}</button>
              <button onClick={() => deleteChat(chat.id)} className="me-1 hidden rounded-md p-1.5 opacity-60 hover:bg-white/10 group-hover:block" title={ar ? 'حذف' : 'Delete'}><Trash2 size={14}/></button>
            </div>
          )) : <p className={\`px-3 py-4 text-xs \${subtle}\`}>{ar ? 'لا توجد محادثات مطابقة' : 'No matching chats'}</p>}
        </div>
        <div className={\`border-t \${border} p-3\`}>
          <button onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-3 rounded-xl p-2 text-start hover:bg-white/10">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600 text-sm font-semibold text-white">E</div>
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{name || userProfile?.fullName || 'EGEI Account'}</div><div className={\`truncate text-xs \${subtle}\`}>{userProfile?.email || 'Electron workspace'}</div></div>
            <MoreHorizontal size={18}/>
          </button>
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className={\`flex h-14 shrink-0 items-center justify-between px-3 md:px-5\`}>
          <div className="flex items-center gap-2">
            {!sidebarOpen && <button onClick={() => setSidebarOpen(true)} className="hidden rounded-lg p-2 hover:bg-white/10 md:block"><PanelLeftOpen size={19}/></button>}
            <button onClick={() => setMobileSidebar(true)} className="rounded-lg p-2 hover:bg-white/10 md:hidden"><Menu size={20}/></button>
            <button onClick={() => setPluginOpen(true)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[17px] font-semibold hover:bg-white/5">
              Electron <span className={\`text-xs font-normal \${subtle}\`}>Preview</span><ChevronDown size={16} className={subtle}/>
            </button>
          </div>
          <div className="flex items-center gap-1">
            <div className={\`hidden items-center gap-1 rounded-full border \${border} px-2.5 py-1.5 text-[11px] \${subtle} sm:flex\`}><span className="h-1.5 w-1.5 rounded-full bg-amber-400"/>{ar ? 'النموذج غير متصل' : 'Model offline'}</div>
            <button onClick={toggleLocale} className="rounded-lg p-2 hover:bg-white/10" title="Language"><Languages size={18}/></button>
            <button onClick={() => setSettingsOpen(true)} className="rounded-lg p-2 hover:bg-white/10" title="Settings"><Settings2 size={18}/></button>
            <button onClick={signOut} className="rounded-lg p-2 hover:bg-white/10" title={ar ? 'تسجيل الخروج' : 'Sign out'}><LogOut size={18}/></button>
          </div>
        </header>

        {isEmpty ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-8">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-blue-600 shadow-lg shadow-blue-950/30"><Sparkles size={25} className="text-white"/></div>
            <h1 className="mb-2 text-center text-2xl font-semibold tracking-tight md:text-[28px]">{ar ? 'بماذا يمكنني مساعدتك؟' : 'What can I help with?'}</h1>
            <p className={\`mb-8 text-center text-sm \${subtle}\`}>{ar ? 'اسأل Electron أو ابدأ بمهمة جديدة.' : 'Ask Electron anything or start with a task.'}</p>
            <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { icon: <FileText size={18}/>, title: ar ? 'لخّص مستندًا' : 'Summarize a document', desc: ar ? 'استخرج أهم النقاط بسرعة' : 'Extract the key points quickly', prompt: ar ? 'ساعدني في تلخيص مستند واستخراج أهم النقاط.' : 'Help me summarize a document and extract its key points.' },
                { icon: <Code2 size={18}/>, title: ar ? 'اكتب كودًا' : 'Write some code', desc: ar ? 'ابنِ أو صحّح مشروعًا' : 'Build or debug a project', prompt: ar ? 'ساعدني في كتابة كود وشرح طريقة عمله.' : 'Help me write code and explain how it works.' },
                { icon: <Activity size={18}/>, title: ar ? 'حلّل بيانات' : 'Analyze data', desc: ar ? 'حوّل الأرقام إلى رؤى' : 'Turn numbers into insights', prompt: ar ? 'أريد تحليل مجموعة بيانات واستخراج مؤشرات مهمة.' : 'I want to analyze a dataset and identify useful insights.' },
                { icon: <Globe2 size={18}/>, title: ar ? 'تعلّم شيئًا جديدًا' : 'Learn something new', desc: ar ? 'اشرح مفهومًا خطوة بخطوة' : 'Understand a concept step by step', prompt: ar ? 'اشرح لي مفهومًا جديدًا خطوة بخطوة مع أمثلة.' : 'Teach me a new concept step by step with examples.' },
              ].map(item => <button key={item.title} onClick={() => { setInput(item.prompt); textareaRef.current?.focus(); }} className={\`rounded-2xl border \${border} p-4 text-start transition hover:bg-white/5\`}><div className="mb-3 flex items-center gap-2 text-sm font-medium">{item.icon}{item.title}</div><p className={\`text-xs \${subtle}\`}>{item.desc}</p></button>)}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-5">
            <div className="mx-auto max-w-3xl space-y-7">
              {activeChat?.messages.map(message => (
                <div key={message.id} className={\`group flex gap-3 \${message.role === 'user' ? 'justify-end' : 'justify-start'}\`}>
                  {message.role === 'assistant' && <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600"><Bot size={17}/></div>}
                  <div className={\`max-w-[88%] \${message.role === 'user' ? 'rounded-3xl bg-[#303030] px-5 py-3.5' : 'pt-1'}\`}>
                    <div className="whitespace-pre-wrap text-[15px] leading-7">{message.content}</div>
                    <div className={\`mt-2 flex items-center gap-1 opacity-0 transition group-hover:opacity-100 \${message.role === 'user' ? 'justify-end' : ''}\`}>
                      <button onClick={() => copyText(message.content, message.id)} className="rounded-md p-1.5 hover:bg-white/10" title={ar ? 'نسخ' : 'Copy'}>{copied === message.id ? <Check size={14}/> : <Copy size={14}/>}</button>
                      {message.role === 'assistant' && <><button className="rounded-md p-1.5 hover:bg-white/10"><ThumbsUp size={14}/></button><button className="rounded-md p-1.5 hover:bg-white/10"><ThumbsDown size={14}/></button></>}
                    </div>
                  </div>
                  {message.role === 'user' && <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#4b5563] text-xs font-semibold">You</div>}
                </div>
              ))}
              <div className={\`rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-5 text-amber-200/90\`}><div className="mb-1 flex items-center gap-2 font-medium"><CircleAlert size={14}/>{ar ? 'وضع المعاينة' : 'Preview mode'}</div>{ar ? 'تم حفظ رسائلك على هذا الجهاز فقط. لن يتم توليد ردود حتى يتم توصيل نموذج Electron.' : 'Your messages are saved on this device only. Replies will be generated once the Electron model endpoint is connected.'}</div>
            </div>
          </div>
        )}

        <div className="shrink-0 px-3 pb-3 pt-2 md:px-5">
          <div className={\`mx-auto max-w-3xl rounded-[26px] border \${dark ? 'border-[#424242] bg-[#303030]' : 'border-[#d7d7dc] bg-white'} shadow-sm\`}>
            {attachments.length > 0 && <div className="flex flex-wrap gap-2 px-4 pt-3">{attachments.map((f, i) => <div key={f.name + i} className="flex max-w-[220px] items-center gap-2 rounded-lg border border-white/10 px-2.5 py-2 text-xs"><File size={14}/><span className="truncate">{f.name}</span><button onClick={() => setAttachments(prev => prev.filter((_, j) => j !== i))}><X size={13}/></button></div>)}</div>}
            <textarea ref={textareaRef} value={input} onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 180) + 'px'; }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} rows={1} placeholder={ar ? 'اسأل Electron أي شيء' : 'Message Electron'} className="max-h-[180px] min-h-[54px] w-full resize-none bg-transparent px-5 pb-2 pt-4 text-[15px] outline-none placeholder:text-[#999]"/>
            <div className="flex items-center justify-between px-3 pb-3">
              <div className="flex items-center gap-1">
                <input ref={fileRef} type="file" multiple className="hidden" onChange={e => setAttachments(prev => [...prev, ...Array.from(e.target.files || [])])}/>
                <button onClick={() => fileRef.current?.click()} className="rounded-full p-2.5 hover:bg-white/10" title={ar ? 'إرفاق ملفات' : 'Attach files'}><Plus size={19}/></button>
                <button onClick={() => setPluginOpen(true)} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-xs hover:bg-white/10"><Plug size={15}/>{ar ? 'الأدوات' : 'Tools'}</button>
                <button onClick={() => notify(ar ? 'البحث على الويب غير مفعّل في المعاينة.' : 'Web search is not enabled in this preview.')} className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-xs hover:bg-white/10 sm:flex"><Globe2 size={15}/>{ar ? 'بحث' : 'Search'}</button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => notify(ar ? 'الإدخال الصوتي سيُضاف عند ربط خدمة الصوت.' : 'Voice input will be available after the voice service is connected.')} className="rounded-full p-2.5 hover:bg-white/10" title={ar ? 'صوت' : 'Voice'}><AudioLines size={18}/></button>
                <button onClick={sendMessage} disabled={!input.trim() && !attachments.length} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition hover:bg-white/80 disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/40" title={ar ? 'إرسال' : 'Send'}><ArrowUp size={19}/></button>
              </div>
            </div>
          </div>
          <p className={\`mx-auto mt-2 max-w-3xl text-center text-[10px] \${subtle}\`}>{ar ? 'قد يخطئ Electron. تحقق من المعلومات المهمة. • وضع معاينة' : 'Electron can make mistakes. Check important info. • Preview mode'}</p>
        </div>
      </main>

      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-white/10 bg-[#333] px-4 py-3 text-xs text-white shadow-xl">{toast}</div>}

      {pluginOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={() => setPluginOpen(false)}>
        <section onClick={e => e.stopPropagation()} className={\`w-full max-w-xl rounded-2xl border \${border} \${dark ? 'bg-[#202020]' : 'bg-white'} p-5 shadow-2xl\`}>
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold">{ar ? 'المكونات الإضافية' : 'Integrations'}</h2><p className={\`mt-1 text-xs \${subtle}\`}>{ar ? 'اربط أدواتك لتوسيع قدرات Electron.' : 'Connect your tools to extend Electron.'}</p></div><button onClick={() => setPluginOpen(false)} className="rounded-lg p-2 hover:bg-white/10"><X size={18}/></button></div>
          <div className={\`mb-4 flex items-center gap-2 rounded-xl border \${border} px-3 py-2.5\`}><Search size={16} className={subtle}/><input value={pluginQuery} onChange={e => setPluginQuery(e.target.value)} placeholder={ar ? 'ابحث عن تكامل' : 'Search integrations'} className="w-full bg-transparent text-sm outline-none"/></div>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {filteredPlugins.map(p => <div key={p.id} className={\`flex items-center gap-3 rounded-xl border \${border} p-3\`}><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-xl">{p.icon}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{p.name}</div><div className={\`mt-0.5 text-xs \${subtle}\`}>{p.detail}</div><div className={\`mt-1 text-[10px] \${subtle}\`}>{p.category} · {ar ? 'يتطلب إعداد OAuth' : 'OAuth setup required'}</div></div><span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-300">{ar ? 'غير متصل' : 'Not connected'}</span></div>)}
          </div>
          <div className={\`mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200/90\`}>{ar ? 'هذه قائمة الواجهة فقط. التفعيل الفعلي يحتاج OAuth آمنًا وربط API واختبارات لكل مزود.' : 'This is the integration catalog UI only. Live access requires secure OAuth, provider APIs, token storage and tests.'}</div>
          <div className="mt-4 flex items-center justify-between"><button onClick={() => { setPluginOpen(false); router.push('/admin/integrations'); }} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-white/10">{ar ? 'إدارة التكاملات' : 'Manage integrations'}<ExternalLink size={14}/></button><button onClick={() => setPluginOpen(false)} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black">{ar ? 'تم' : 'Done'}</button></div>
        </section>
      </div>}

      {settingsOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={() => setSettingsOpen(false)}>
        <section onClick={e => e.stopPropagation()} className={\`w-full max-w-md rounded-2xl border \${border} \${dark ? 'bg-[#202020]' : 'bg-white'} p-5 shadow-2xl\`}>
          <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold">{ar ? 'الإعدادات' : 'Settings'}</h2><button onClick={() => setSettingsOpen(false)} className="rounded-lg p-2 hover:bg-white/10"><X size={18}/></button></div>
          <div className={\`divide-y \${border}\`}>
            <div className="flex items-center justify-between py-4"><div><div className="text-sm font-medium">{ar ? 'المظهر' : 'Appearance'}</div><div className={\`mt-1 text-xs \${subtle}\`}>{ar ? 'فاتح أو داكن' : 'Light or dark theme'}</div></div><button onClick={() => setDark(v => !v)} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm">{dark ? <Moon size={15}/> : <Sun size={15}/ >}{dark ? (ar ? 'داكن' : 'Dark') : (ar ? 'فاتح' : 'Light')}</button></div>
            <div className="flex items-center justify-between py-4"><div><div className="text-sm font-medium">{ar ? 'اللغة' : 'Language'}</div><div className={\`mt-1 text-xs \${subtle}\`}>{ar ? 'العربية' : 'English'}</div></div><button onClick={toggleLocale} className="rounded-lg border border-white/10 px-3 py-2 text-sm">{ar ? 'English' : 'العربية'}</button></div>
            <div className="flex items-center justify-between py-4"><div><div className="text-sm font-medium">{ar ? 'سجل المحادثات' : 'Chat history'}</div><div className={\`mt-1 text-xs \${subtle}\`}>{ar ? 'مسح المحادثات المحفوظة على هذا الجهاز' : 'Clear locally saved conversations'}</div></div><button onClick={() => { localStorage.removeItem(STORAGE_KEY); const c = makeChat(); setChats([c]); setActiveId(c.id); setSettingsOpen(false); }} className="rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-400">{ar ? 'مسح' : 'Clear'}</button></div>
          </div>
          <p className={\`mt-4 text-[11px] leading-5 \${subtle}\`}>{ar ? 'إعدادات الحساب والتكاملات المتقدمة ستظهر هنا بعد اكتمال ربط الخدمات.' : 'Account and advanced integration settings will be available as services are connected.'}</p>
          <button onClick={() => setSettingsOpen(false)} className="mt-4 w-full rounded-lg bg-white py-2.5 text-sm font-medium text-black">{ar ? 'إغلاق' : 'Close'}</button>
        </section>
      </div>}
    </div>
  );
}
