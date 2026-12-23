'use client';

import { useState } from 'react';
import {
  ArrowLeft, BarChart3, Check, ChevronDown, Globe2, LayoutDashboard,
  Menu, Package, Palette, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles,
  Store, Truck, Users, X, CreditCard
} from 'lucide-react';

const features = [
  { icon: Package, title: 'إدارة المنتجات', text: 'أضف منتجاتك وصورها وأسعارها ومخزونها من لوحة واحدة.' },
  { icon: ShoppingCart, title: 'طلبات في مكان واحد', text: 'استقبل الطلبات وتابع حالتها من لحظة الشراء حتى التسليم.' },
  { icon: Palette, title: 'متجر بهويتك', text: 'اختر شكل متجرك وألوانه وأقسامه بما يناسب علامتك التجارية.' },
  { icon: BarChart3, title: 'أرقام واضحة', text: 'تابع المبيعات والمنتجات الأكثر طلبًا وأداء متجرك.' },
  { icon: Truck, title: 'إدارة الشحن', text: 'نظّم بيانات التوصيل ومناطق الشحن وتكاليفها.' },
  { icon: Sparkles, title: 'مساعد ذكي', text: 'مساعدة بالذكاء الاصطناعي في وصف المنتجات وفهم أداء متجرك.' },
];
const steps = [
  { n: '01', title: 'أنشئ حسابك', text: 'سجّل بياناتك واختر اسمًا مميزًا لمتجرك.' },
  { n: '02', title: 'أضف منتجاتك', text: 'ارفع الصور واكتب الأسعار والتفاصيل وحدد الكميات.' },
  { n: '03', title: 'شارك رابطك', text: 'احصل على رابط متجرك وابدأ استقبال طلبات عملائك.' },
];
const products = [
  { name: 'ساعة كلاسيكية', price: '1,250 ج.م', emoji: '⌚', color: 'from-amber-100 to-orange-50' },
  { name: 'حقيبة يومية', price: '890 ج.م', emoji: '👜', color: 'from-rose-100 to-pink-50' },
  { name: 'سماعة لاسلكية', price: '1,490 ج.م', emoji: '🎧', color: 'from-sky-100 to-cyan-50' },
];

export function EgaiShopLanding() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(0);
  const [storeName, setStoreName] = useState('my-store');
  const [copied, setCopied] = useState(false);
  const storeSlug = storeName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'my-store';
  const faqs = [
    ['هل أحتاج إلى خبرة برمجية لإنشاء متجري؟', 'لا. الفكرة أن تنشئ متجرك وتديره من لوحة تحكم سهلة دون الحاجة إلى كتابة كود.'],
    ['هل سيكون لكل متجر رابط مستقل؟', 'نعم. الخطة هي توفير رابط فرعي لكل متجر تحت نطاق المنصة، مع إمكانية ربط نطاق خاص لاحقًا.'],
    ['هل يمكنني إدارة المنتجات والطلبات بنفسي؟', 'نعم. ستتمكن من إضافة المنتجات وتعديلها ومتابعة الطلبات والعملاء والمخزون من لوحة واحدة.'],
    ['هل يمكن للعملاء الشراء من المتجر مباشرة؟', 'نعم. واجهة المتجر مخصصة للتصفح والسلة وإرسال الطلب، وسيتم تفعيل وسائل الدفع والشحن تدريجيًا.'],
  ];

  return (
    <main dir="rtl" className="min-h-screen overflow-hidden bg-[#fbfaf8] text-[#17221e]">
      <header className="sticky top-0 z-50 border-b border-[#e9e8e2] bg-[#fbfaf8]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 lg:px-8">
          <a href="#" className="flex items-center gap-3" aria-label="EGAI Shop home">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#173f32] text-white shadow-lg"><ShoppingBag size={21}/></span>
            <span className="leading-tight"><strong className="block text-[19px] font-black tracking-tight">EGAI<span className="text-[#d18a43]">.SHOP</span></strong><small className="text-[10px] font-semibold tracking-[.18em] text-[#7d8982]">YOUR STORE, YOUR WAY</small></span>
          </a>
          <nav className="hidden items-center gap-8 text-[13px] font-semibold text-[#59665f] md:flex">
            <a href="#features" className="transition hover:text-[#173f32]">المميزات</a><a href="#how" className="transition hover:text-[#173f32]">كيف تعمل</a><a href="#store-preview" className="transition hover:text-[#173f32]">معاينة المتجر</a><a href="#faq" className="transition hover:text-[#173f32]">الأسئلة الشائعة</a>
          </nav>
          <div className="hidden items-center gap-3 md:flex"><a href="#how" className="rounded-xl px-4 py-2.5 text-[13px] font-bold text-[#425148] hover:bg-[#f0f1ec]">كيف تبدأ؟</a><a href="#store-preview" className="inline-flex items-center gap-2 rounded-xl bg-[#173f32] px-5 py-3 text-[13px] font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#205541]">اكتشف المنصة <ArrowLeft size={15}/></a></div>
          <button className="rounded-xl border border-[#e6e7df] p-2.5 md:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label="فتح القائمة">{menuOpen ? <X/> : <Menu/>}</button>
        </div>
        {menuOpen && <nav className="grid gap-1 border-t border-[#e9e8e2] bg-[#fbfaf8] p-4 text-sm font-semibold md:hidden"><a onClick={() => setMenuOpen(false)} className="rounded-lg p-3" href="#features">المميزات</a><a onClick={() => setMenuOpen(false)} className="rounded-lg p-3" href="#how">كيف تعمل</a><a onClick={() => setMenuOpen(false)} className="rounded-lg p-3" href="#store-preview">معاينة المتجر</a><a onClick={() => setMenuOpen(false)} className="rounded-lg p-3" href="#faq">الأسئلة الشائعة</a></nav>}
      </header>

      <section className="relative">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-[#e7eee6] blur-3xl"/><div className="pointer-events-none absolute -left-40 top-20 h-[420px] w-[420px] rounded-full bg-[#f5eadb] blur-3xl"/>
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-16 lg:grid-cols-[.94fr_1.06fr] lg:px-8 lg:pb-28 lg:pt-24">
          <div className="relative z-10">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#dfe8dd] bg-white/80 px-4 py-2 text-[11px] font-bold text-[#32664d] shadow-sm"><span className="h-2 w-2 rounded-full bg-[#d18a43]"/> منصتك لإطلاق متجرك الإلكتروني</div>
            <h1 className="max-w-2xl text-[43px] font-black leading-[1.25] tracking-[-.045em] sm:text-5xl lg:text-[62px]">متجرك الإلكتروني،<br/><span className="text-[#d18a43]">على مزاجك.</span></h1>
            <p className="mt-6 max-w-xl text-[16px] leading-8 text-[#68756d] sm:text-[18px]">أنشئ متجرك، أضف منتجاتك، وشارك رابطك مع عملائك. كل أدوات البيع وإدارة الطلبات في مكان واحد، بدون تعقيد تقني.</p>
            <div className="mt-9 flex flex-wrap items-center gap-3"><a href="#store-preview" className="inline-flex items-center gap-3 rounded-2xl bg-[#173f32] px-6 py-4 text-sm font-extrabold text-white shadow-xl transition hover:-translate-y-1 hover:bg-[#205541]">شوف متجرك هيكون عامل إزاي <ArrowLeft size={17}/></a><a href="#how" className="rounded-2xl border border-[#dedfd7] bg-white/70 px-6 py-4 text-sm font-bold text-[#425148] hover:bg-white">اعرف طريقة العمل</a></div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-[#77847b]"><span className="flex items-center gap-2"><Check size={15} className="text-[#3e7a5a]"/> بدون برمجة</span><span className="flex items-center gap-2"><Check size={15} className="text-[#3e7a5a]"/> رابط خاص لمتجرك</span><span className="flex items-center gap-2"><Check size={15} className="text-[#3e7a5a]"/> مناسب للموبايل</span></div>
          </div>
          <div className="relative mx-auto w-full max-w-[620px]"><div className="absolute -inset-5 rounded-[34px] bg-gradient-to-br from-[#dfe9dc] via-transparent to-[#f3e3cf] blur-xl"/>
            <div className="relative overflow-hidden rounded-[28px] border border-white bg-white p-3 shadow-[0_35px_100px_-35px_rgba(23,63,50,.28)] sm:p-4">
              <div className="flex items-center justify-between border-b border-[#eff0eb] px-3 pb-4 pt-2"><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#d5a17a]"/><span className="h-2.5 w-2.5 rounded-full bg-[#e8d08c]"/><span className="h-2.5 w-2.5 rounded-full bg-[#a7c8a9]"/></div><div className="rounded-lg bg-[#f5f6f2] px-4 py-1.5 text-[10px] font-semibold text-[#8a958d]" dir="ltr">ahmed.egai.shop</div><Globe2 size={15} className="text-[#87938b]"/></div>
              <div className="grid grid-cols-[104px_1fr] gap-3 p-2 sm:grid-cols-[132px_1fr] sm:gap-4 sm:p-3">
                <aside className="rounded-2xl bg-[#f5f6f2] p-3"><div className="mb-6 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#173f32] text-white"><Store size={13}/></span><span className="text-[10px] font-black">متجري</span></div>{['الرئيسية','المنتجات','الطلبات','العملاء','الإعدادات'].map((item,i)=><div key={item} className={'mb-1 rounded-lg px-2 py-2 text-[9px] font-bold ' + (i===1?'bg-white text-[#173f32] shadow-sm':'text-[#8a958d]')}>{item}</div>)}<div className="mt-8 rounded-xl bg-[#e7eee6] p-2"><Sparkles size={13} className="mb-2 text-[#397153]"/><p className="text-[8px] font-bold leading-4 text-[#397153]">متجرك جاهز للنمو</p></div></aside>
                <div className="min-w-0"><div className="flex items-center justify-between"><div><p className="text-[9px] text-[#98a29b]">أهلاً أحمد 👋</p><h3 className="mt-1 text-sm font-black sm:text-base">نظرة عامة</h3></div><span className="rounded-lg bg-[#f5f6f2] p-2 text-[#65746b]"><LayoutDashboard size={14}/></span></div>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">{[['إجمالي الطلبات','128','+12.5%'],['مبيعات الشهر','24,850 ج.م','+8.2%']].map(([l,v,c])=><div key={l} className="rounded-xl border border-[#edf0e9] p-3"><p className="text-[8px] text-[#98a29b]">{l}</p><p className="mt-2 text-[14px] font-black sm:text-lg" dir="ltr">{v}</p><p className="mt-1 text-[8px] font-bold text-[#47845e]">{c} هذا الشهر</p></div>)}</div>
                  <div className="mt-3 rounded-xl border border-[#edf0e9] p-3"><div className="flex items-center justify-between"><p className="text-[9px] font-extrabold">أداء المبيعات</p><span className="text-[8px] text-[#98a29b]">آخر 7 أيام</span></div><div className="mt-4 flex h-[78px] items-end gap-2">{[32,48,39,68,53,83,62,94,71,88,58,78].map((h,i)=><div key={i} style={{height: h + '%'}} className={'flex-1 rounded-t-md ' + (i===7?'bg-[#d18a43]':'bg-[#dce8dc]')}/>)}</div></div>
                  <div className="mt-3 rounded-xl border border-[#edf0e9] p-3"><div className="mb-3 flex items-center justify-between"><p className="text-[9px] font-extrabold">أحدث الطلبات</p><span className="text-[8px] text-[#b17a3d]">عرض الكل</span></div>{[['#EG-1048','مريم أحمد','850 ج.م'],['#EG-1047','عمر خالد','1,250 ج.م']].map(row=><div key={row[0]} className="flex items-center justify-between border-t border-[#f0f1ed] py-2 text-[8px]"><span className="font-bold text-[#68756d]">{row[0]}</span><span className="text-[#87938b]">{row[1]}</span><b>{row[2]}</b></div>)}</div>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#173f32] px-4 py-3 text-white"><span className="text-[10px] font-bold">متجرك متاح لعملائك على الإنترنت</span><span className="flex items-center gap-1.5 text-[9px] text-[#d8e8d9]"><span className="h-1.5 w-1.5 rounded-full bg-[#b6d7a8]"/> متصل</span></div>
            </div>
            <div className="absolute -bottom-6 -right-5 hidden rounded-2xl border border-[#e8e9e1] bg-white px-4 py-3 shadow-xl sm:block"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f8eee2] text-[#b77b3b]"><ShoppingBag size={17}/></span><div><p className="text-[10px] font-bold text-[#7c8981]">طلب جديد وصل!</p><p className="text-xs font-black">+ 1,250 ج.م</p></div></div></div>
          </div>
        </div>
      </section>

      <section className="border-y border-[#e9e8e2] bg-white py-7"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-12 gap-y-4 px-5 text-xs font-bold text-[#78847d]"><span>كل ما تحتاجه للبيع أونلاين</span><span className="flex items-center gap-2"><Store size={16} className="text-[#d18a43]"/> متجر مستقل</span><span className="flex items-center gap-2"><Package size={16} className="text-[#d18a43]"/> منتجات ومخزون</span><span className="flex items-center gap-2"><ShoppingCart size={16} className="text-[#d18a43]"/> طلبات ومبيعات</span><span className="flex items-center gap-2"><ShieldCheck size={16} className="text-[#d18a43]"/> إدارة آمنة</span></div></section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-24 lg:px-8"><div className="mx-auto max-w-2xl text-center"><p className="text-xs font-black tracking-[.15em] text-[#b77b3b]">كل شيء في مكان واحد</p><h2 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">أدوات تساعدك تبيع وتكبر</h2><p className="mt-4 text-sm leading-7 text-[#78847d]">من أول منتج تضيفه، لحد ما تتابع طلباتك ومبيعاتك. إدارة متجرك تبقى أبسط وأوضح.</p></div><div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon:Icon,title,text})=><article key={title} className="group rounded-[22px] border border-[#e9eae4] bg-white p-7 transition duration-300 hover:-translate-y-1 hover:border-[#cbd9ca] hover:shadow-lg"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf3ec] text-[#32664d] transition group-hover:bg-[#173f32] group-hover:text-white"><Icon size={21}/></span><h3 className="mt-6 text-lg font-black">{title}</h3><p className="mt-3 text-sm leading-7 text-[#78847d]">{text}</p></article>)}</div></section>

      <section id="how" className="bg-[#173f32] py-24 text-white"><div className="mx-auto max-w-7xl px-5 lg:px-8"><div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr]"><div><p className="text-xs font-black tracking-[.15em] text-[#e4b77d]">ابدأ ببساطة</p><h2 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">من فكرتك لأول طلب،<br/>في خطوات واضحة.</h2><p className="mt-5 max-w-sm text-sm leading-7 text-[#d0ded4]">مش محتاج تبني موقع من الصفر أو تدخل في تفاصيل تقنية. ركّز على منتجاتك وعملائك، وسيب إدارة المتجر للمنصة.</p><a href="#store-preview" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-black text-[#173f32] hover:bg-[#f5eadb]">جرّب معاينة المتجر <ArrowLeft size={16}/></a></div><div className="grid gap-4 sm:grid-cols-3">{steps.map(s=><div key={s.n} className="rounded-[22px] border border-white/15 bg-white/[.06] p-6"><span className="font-mono text-sm font-bold text-[#e4b77d]">{s.n}</span><h3 className="mt-8 text-lg font-black">{s.title}</h3><p className="mt-3 text-sm leading-7 text-[#c6d7cb]">{s.text}</p></div>)}</div></div></div></section>

      <section id="store-preview" className="mx-auto max-w-7xl px-5 py-24 lg:px-8"><div className="grid items-center gap-12 lg:grid-cols-[.8fr_1.2fr]"><div><p className="text-xs font-black tracking-[.15em] text-[#b77b3b]">رابطك الخاص</p><h2 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">كل متجر له مساحته<br/>وشكله ورابطه.</h2><p className="mt-5 text-sm leading-7 text-[#78847d]">كل تاجر يحصل على رابط فرعي مستقل تحت نطاق EGAI.SHOP. يشارك الرابط مع عملائه، فيشاهدون متجره ومنتجاته فقط.</p><label className="mt-8 block text-xs font-extrabold text-[#526158]" htmlFor="store-name">جرّب اسم رابط متجرك</label><div className="mt-2 flex flex-col gap-2 rounded-2xl border border-[#dfe4db] bg-white p-2 sm:flex-row sm:items-center"><div className="flex min-w-0 flex-1 items-center gap-1 px-3" dir="ltr"><input id="store-name" value={storeName} onChange={e=>{setStoreName(e.target.value);setCopied(false);}} className="min-w-0 flex-1 bg-transparent py-3 text-left text-sm font-bold text-[#173f32] outline-none"/><span className="whitespace-nowrap text-xs text-[#98a29b]">.egai.shop</span></div><button onClick={()=>{navigator.clipboard?.writeText(storeSlug+'.egai.shop');setCopied(true);}} className="rounded-xl bg-[#173f32] px-5 py-3 text-xs font-black text-white hover:bg-[#205541]">{copied?'تم النسخ':'انسخ الرابط'}</button></div><p className="mt-2 text-[11px] text-[#9aa49d]">هذه معاينة توضيحية للرابط وليست حجزًا لاسم متجر فعلي حتى الآن.</p><div className="mt-7 flex items-center gap-3 text-xs font-bold text-[#68756d]"><ShieldCheck size={17} className="text-[#3e7a5a}"/> واجهة مستقلة لكل متجر</div></div>
          <div className="overflow-hidden rounded-[26px] border border-[#e5e7df] bg-white p-4 shadow-xl sm:p-6"><div className="flex items-center justify-between border-b border-[#eff0eb] pb-4"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#173f32] text-white"><Store size={15}/></span><div><p className="text-xs font-black">متجر أحمد</p><p className="text-[9px] text-[#9aa49d]">اختيارات مميزة ليومك</p></div></div><span className="rounded-full bg-[#edf3ec] px-3 py-1.5 text-[9px] font-bold text-[#397153]">متجر إلكتروني</span></div><div className="my-5 rounded-2xl bg-gradient-to-l from-[#e9eee5] to-[#f8eee2] p-6 sm:p-8"><p className="text-[10px] font-bold text-[#7a887d]">اكتشف مجموعتنا الجديدة</p><h3 className="mt-2 text-2xl font-black text-[#173f32]">اختار اللي يشبهك.</h3><p className="mt-2 text-xs text-[#78847d]">منتجات مختارة بعناية، وتجربة شراء سهلة.</p><span className="mt-5 inline-flex rounded-lg bg-[#173f32] px-4 py-2 text-[10px] font-bold text-white">تسوق الآن</span></div><div className="grid grid-cols-3 gap-2 sm:gap-3">{products.map(p=><div key={p.name} className="min-w-0"><div className={'flex aspect-[4/4.5] items-center justify-center rounded-xl bg-gradient-to-br '+p.color+' text-4xl sm:text-5xl'}>{p.emoji}</div><p className="mt-2 truncate text-[10px] font-black sm:text-xs">{p.name}</p><p className="mt-1 text-[9px] font-bold text-[#b77b3b] sm:text-[10px]">{p.price}</p></div>)}</div></div>
        </div></section>

      <section className="bg-[#f2f3ee] py-20"><div className="mx-auto grid max-w-6xl items-center gap-8 px-5 md:grid-cols-[1fr_auto] lg:px-8"><div><p className="text-xs font-black text-[#b77b3b]">جاهز تبدأ؟</p><h2 className="mt-3 text-3xl font-black">خلّي منتجاتك توصل لعملاء أكتر.</h2><p className="mt-3 text-sm text-[#78847d]">EGAI.SHOP — أدوات متجرك في مكان واحد.</p></div><a href="#how" className="inline-flex items-center justify-center gap-3 rounded-2xl bg-[#173f32] px-7 py-4 text-sm font-black text-white hover:bg-[#205541]">اكتشف طريقة العمل <ArrowLeft size={16}/></a></div></section>

      <section id="faq" className="mx-auto max-w-4xl px-5 py-24"><div className="text-center"><p className="text-xs font-black tracking-[.15em] text-[#b77b3b]">محتاج تعرف أكتر؟</p><h2 className="mt-3 text-3xl font-black">أسئلة بتتكرر</h2></div><div className="mt-10 divide-y divide-[#e8e9e2] border-y border-[#e8e9e2]">{faqs.map(([q,a],i)=><div key={q} className="py-5"><button onClick={()=>setFaqOpen(faqOpen===i?-1:i)} className="flex w-full items-center justify-between gap-4 text-right text-sm font-extrabold"><span>{q}</span><ChevronDown size={17} className={'shrink-0 text-[#9aa49d] transition '+(faqOpen===i?'rotate-180':'')}/></button>{faqOpen===i&&<p className="mt-4 max-w-3xl text-sm leading-7 text-[#78847d]">{a}</p>}</div>)}</div></section>

      <footer className="border-t border-[#e9e8e2] bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#173f32] text-white"><ShoppingBag size={16}/></span><strong className="text-sm font-black">EGAI<span className="text-[#d18a43]">.SHOP</span></strong></div><p className="text-xs text-[#98a29b]">منصتك لبناء وإدارة متجرك الإلكتروني.</p><p className="text-[10px] text-[#a6afa8]">© {new Date().getFullYear()} EGAI.SHOP. جميع الحقوق محفوظة.</p></div></footer>
    </main>
  );
}
