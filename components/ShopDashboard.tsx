'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Package, ShoppingCart, Users, ChartNoAxesCombined,
  Settings, Bell, Search, Plus, Pencil, Trash2, X, Menu, ArrowUpLeft,
  TrendingUp, Clock3, CheckCircle2, Truck, CircleAlert, ImagePlus,
  ExternalLink, ChevronDown, Store, SlidersHorizontal
} from 'lucide-react';

type Product = { id: number; name: string; category: string; price: number; stock: number; status: 'نشط' | 'مسودة'; emoji: string };
const initialProducts: Product[] = [
  { id: 1, name: 'ساعة كلاسيكية', category: 'إكسسوارات', price: 1250, stock: 18, status: 'نشط', emoji: '⌚' },
  { id: 2, name: 'حقيبة يومية', category: 'حقائب', price: 890, stock: 7, status: 'نشط', emoji: '👜' },
  { id: 3, name: 'سماعة لاسلكية', category: 'إلكترونيات', price: 1490, stock: 0, status: 'مسودة', emoji: '🎧' },
  { id: 4, name: 'نظارة شمسية', category: 'إكسسوارات', price: 650, stock: 24, status: 'نشط', emoji: '🕶️' },
];
const orders = [
  { id: '#EG-1048', customer: 'مريم أحمد', date: 'منذ 12 دقيقة', total: 850, status: 'طلب جديد' },
  { id: '#EG-1047', customer: 'عمر خالد', date: 'منذ ساعة', total: 1250, status: 'قيد التجهيز' },
  { id: '#EG-1046', customer: 'سارة محمد', date: 'أمس، 6:30 م', total: 1490, status: 'تم الشحن' },
  { id: '#EG-1045', customer: 'يوسف علي', date: 'أمس، 2:15 م', total: 650, status: 'تم التسليم' },
];
const money = (n: number) => n.toLocaleString('en-US') + ' ج.م';

export function ShopDashboard() {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: '', category: 'عام', price: '', stock: '', emoji: '📦', status: 'نشط' as 'نشط' | 'مسودة' });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('egai-shop-demo-products');
      if (saved) setProducts(JSON.parse(saved));
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem('egai-shop-demo-products', JSON.stringify(products)); } catch {}
  }, [products]);

  const filtered = useMemo(() => products.filter(p => (p.name + ' ' + p.category).toLowerCase().includes(query.toLowerCase())), [products, query]);
  const openAdd = () => { setEditing(null); setForm({ name: '', category: 'عام', price: '', stock: '', emoji: '📦', status: 'نشط' }); setModal(true); };
  const openEdit = (p: Product) => { setEditing(p); setForm({ name: p.name, category: p.category, price: String(p.price), stock: String(p.stock), emoji: p.emoji, status: p.status }); setModal(true); };
  const saveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || Number(form.price) <= 0 || Number(form.stock) < 0) return;
    if (editing) {
      setProducts(prev => prev.map(p => p.id === editing.id ? { ...p, name: form.name.trim(), category: form.category, price: Number(form.price), stock: Number(form.stock), emoji: form.emoji, status: form.status } : p));
      setNotice('تم تحديث المنتج بنجاح');
    } else {
      setProducts(prev => [{ id: Date.now(), name: form.name.trim(), category: form.category, price: Number(form.price), stock: Number(form.stock), emoji: form.emoji, status: form.status }, ...prev]);
      setNotice('تمت إضافة المنتج بنجاح');
    }
    setModal(false);
    window.setTimeout(() => setNotice(''), 2600);
  };
  const removeProduct = (id: number) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المنتج؟')) return;
    setProducts(prev => prev.filter(p => p.id !== id));
    setNotice('تم حذف المنتج');
    window.setTimeout(() => setNotice(''), 2600);
  };

  const nav = [
    { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
    { id: 'products', label: 'المنتجات', icon: Package },
    { id: 'orders', label: 'الطلبات', icon: ShoppingCart, count: '4' },
    { id: 'customers', label: 'العملاء', icon: Users },
    { id: 'analytics', label: 'التقارير', icon: ChartNoAxesCombined },
    { id: 'settings', label: 'إعدادات المتجر', icon: Settings },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-[#f6f7f4] text-[#192820]">
      <header className="sticky top-0 z-40 flex h-[72px] items-center justify-between border-b border-[#e8ebe5] bg-white/95 px-4 backdrop-blur md:px-7">
        <div className="flex items-center gap-3">
          <button onClick={() => setMobileMenu(!mobileMenu)} className="rounded-xl border border-[#e8ebe5] p-2 lg:hidden" aria-label="القائمة"><Menu size={19}/></button>
          <a href="/" className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173f32] text-white"><Store size={18}/></span><span className="text-[17px] font-black">EGAI<span className="text-[#d18a43]">.SHOP</span></span></a>
          <span className="hidden h-7 w-px bg-[#e8ebe5] sm:block"/>
          <span className="hidden text-xs font-semibold text-[#839087] sm:block">لوحة تحكم التاجر</span>
        </div>
        <div className="flex items-center gap-3">
          <a href="/" className="hidden items-center gap-2 rounded-xl border border-[#e7ebe4] px-3 py-2 text-xs font-bold text-[#526158] hover:bg-[#f6f7f4] sm:flex"><ExternalLink size={14}/> عرض المتجر</a>
          <button className="relative rounded-xl p-2.5 text-[#64736a] hover:bg-[#f4f6f1]" aria-label="الإشعارات"><Bell size={19}/><span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#d18a43] ring-2 ring-white"/></button>
          <div className="flex items-center gap-2 border-r border-[#e8ebe5] pr-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3e8d9] text-sm font-black text-[#956331]">أ</span><div className="hidden sm:block"><p className="text-xs font-extrabold">أحمد محمد</p><p className="text-[10px] text-[#8b978f]">مالك المتجر</p></div><ChevronDown size={14} className="hidden text-[#89958d] sm:block"/></div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1500px]">
        {mobileMenu && <button aria-label="إغلاق القائمة" onClick={() => setMobileMenu(false)} className="fixed inset-0 z-30 bg-black/30 lg:hidden"/>}
        <aside className={'fixed bottom-0 right-0 top-[72px] z-40 w-[260px] border-l border-[#e8ebe5] bg-white p-4 transition-transform lg:sticky lg:top-[72px] lg:block lg:h-[calc(100vh-72px)] lg:translate-x-0 ' + (mobileMenu ? 'translate-x-0' : 'translate-x-full lg:translate-x-0')}>
          <div className="mb-5 rounded-2xl bg-[#f3f6f1] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#32664d]"><Store size={17}/></span><div><p className="text-xs font-black">متجر أحمد</p><p className="text-[10px] text-[#839087]">ahmed.egai.shop</p></div></div><span className="h-2 w-2 rounded-full bg-[#4f9a68]"/></div><button className="mt-3 w-full rounded-lg border border-[#dfe7dc] bg-white px-3 py-2 text-[10px] font-bold text-[#42634e]" onClick={() => setNotice('الرابط التجريبي: ahmed.egai.shop')}>نسخ رابط المتجر</button></div>
          <p className="mb-3 px-3 text-[10px] font-black tracking-wider text-[#a0aaa2]">القائمة الرئيسية</p>
          <nav className="space-y-1">{nav.map(item => <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenu(false); }} className={'flex w-full items-center justify-between rounded-xl px-3 py-3 text-right text-[13px] font-bold transition ' + (activeTab === item.id ? 'bg-[#eaf1e9] text-[#24543c]' : 'text-[#6e7b72] hover:bg-[#f7f8f5]')}><span className="flex items-center gap-3"><item.icon size={17}/>{item.label}</span>{item.count && <span className="rounded-md bg-[#f8eee2] px-2 py-0.5 text-[10px] text-[#a56d32]">{item.count}</span>}</button>)}</nav>
          <div className="absolute bottom-5 left-4 right-4 rounded-2xl bg-[#173f32] p-4 text-white"><p className="text-xs font-black">خلّي متجرك يكبر</p><p className="mt-2 text-[10px] leading-5 text-[#d1e0d5]">تابع منتجاتك وطلباتك من مكان واحد.</p><div className="mt-3 flex items-center gap-2 text-[10px] font-bold text-[#e4b77d]"><TrendingUp size={14}/> ابدأ بإضافة منتجاتك</div></div>
        </aside>

        <section className="min-w-0 flex-1 px-4 py-7 md:px-8 lg:px-10">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold text-[#89958d]">الأربعاء، 23 ديسمبر 2026</p><h1 className="mt-2 text-2xl font-black tracking-tight">{nav.find(n => n.id === activeTab)?.label || 'لوحة التحكم'}</h1><p className="mt-1 text-xs text-[#839087]">أهلاً أحمد، دي نظرة على نشاط متجرك.</p></div><button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-[#173f32] px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-[#173f32]/10 transition hover:-translate-y-0.5 hover:bg-[#24543c]"><Plus size={16}/> إضافة منتج</button></div>

          {activeTab === 'overview' && <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'إجمالي المبيعات', value: '24,850 ج.م', change: '+8.2%', icon: TrendingUp, bg: 'bg-[#eaf2e9]', color: 'text-[#397451]' },
                { label: 'الطلبات', value: '128', change: '+12.5%', icon: ShoppingCart, bg: 'bg-[#f8eee2]', color: 'text-[#b77b3b]' },
                { label: 'المنتجات', value: String(products.length), change: 'في متجرك', icon: Package, bg: 'bg-[#eaf0f6]', color: 'text-[#557b9b]' },
                { label: 'العملاء', value: '86', change: '+6 هذا الأسبوع', icon: Users, bg: 'bg-[#f3eaf5]', color: 'text-[#8c6499]' },
              ].map((s) => <article key={s.label} className="rounded-2xl border border-[#e8ebe5] bg-white p-5"><div className="flex items-center justify-between"><span className="text-xs font-bold text-[#839087]">{s.label}</span><span className={'flex h-10 w-10 items-center justify-center rounded-xl '+s.bg+' '+s.color}><s.icon size={19}/></span></div><p className="mt-4 text-2xl font-black tabular-nums">{s.value}</p><p className="mt-2 text-[10px] font-bold text-[#4f9065]">{s.change}</p></article>)}
            </div>
            <div className="mt-6 grid gap-5 xl:grid-cols-[1.4fr_.9fr]">
              <article className="rounded-2xl border border-[#e8ebe5] bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="text-sm font-black">نظرة على المبيعات</h2><p className="mt-1 text-[10px] text-[#929d95]">أداء آخر 7 أيام · بيانات تجريبية</p></div><button className="rounded-lg border border-[#e8ebe5] px-3 py-2 text-[10px] font-bold text-[#65746b]">هذا الأسبوع <ChevronDown size={12} className="inline"/></button></div><div className="mt-8 flex h-48 items-end gap-3 border-b border-[#edf0eb] px-2">{[38,55,44,72,60,88,66].map((h,i)=><div key={i} className="flex flex-1 flex-col items-center gap-2"><div className={'w-full max-w-12 rounded-t-lg '+(i===5?'bg-[#d18a43]':'bg-[#dce9dc]')} style={{height:h+'%'}}/><span className="text-[9px] text-[#9aa49d]">{['خ','س','ح','ن','ث','ر','خ'][i]}</span></div>)}</div></article>
              <article className="rounded-2xl border border-[#e8ebe5] bg-white p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-black">حالة الطلبات</h2><ShoppingCart size={17} className="text-[#9aa49d]"/></div><div className="mt-5 space-y-5">{[['طلبات جديدة',12,'bg-[#d18a43]'],['قيد التجهيز',8,'bg-[#6d9a78]'],['تم الشحن',21,'bg-[#7195b1]'],['تم التسليم',87,'bg-[#b5cbb5]']].map(([l,v,c])=><div key={String(l)}><div className="mb-2 flex justify-between text-xs"><span className="font-semibold text-[#65746b]">{l}</span><b>{v}</b></div><div className="h-2 overflow-hidden rounded-full bg-[#f0f2ed]"><div className={'h-full rounded-full '+c} style={{width:(Number(v)/128*100)+'%'}}/></div></div>)}</div></article>
            </div>
            <OrdersTable compact/>
            <ProductsTable products={products.slice(0,4)} onEdit={openEdit} onDelete={removeProduct} compact/>
          </>}

          {activeTab === 'products' && <ProductsTable products={filtered} onEdit={openEdit} onDelete={removeProduct} query={query} setQuery={setQuery}/>}
          {activeTab === 'orders' && <OrdersTable/>}
          {activeTab === 'customers' && <div className="rounded-2xl border border-[#e8ebe5] bg-white p-12 text-center"><Users size={32} className="mx-auto text-[#9aa49d]"/><h2 className="mt-4 font-black">إدارة العملاء</h2><p className="mt-2 text-xs text-[#839087]">قائمة العملاء وتفاصيلهم ستظهر هنا بعد ربط قاعدة البيانات.</p></div>}
          {activeTab === 'analytics' && <div className="rounded-2xl border border-[#e8ebe5] bg-white p-12 text-center"><ChartNoAxesCombined size={32} className="mx-auto text-[#9aa49d]"/><h2 className="mt-4 font-black">تقارير المتجر</h2><p className="mt-2 text-xs text-[#839087]">التقارير التفصيلية قيد التطوير.</p></div>}
          {activeTab === 'settings' && <div className="max-w-2xl rounded-2xl border border-[#e8ebe5] bg-white p-6"><h2 className="font-black">إعدادات المتجر</h2><label className="mt-5 block text-xs font-bold text-[#68766d]">اسم المتجر</label><input defaultValue="متجر أحمد" className="mt-2 w-full rounded-xl border border-[#e2e7df] px-4 py-3 text-sm outline-none focus:border-[#71977b]"/><label className="mt-4 block text-xs font-bold text-[#68766d]">رابط المتجر</label><input readOnly value="ahmed.egai.shop" dir="ltr" className="mt-2 w-full rounded-xl border border-[#e2e7df] bg-[#f7f8f5] px-4 py-3 text-left text-sm outline-none"/><p className="mt-3 text-[10px] text-[#9aa49d]">إعدادات تجريبية — لن يتم حفظها على الخادم في هذه النسخة.</p></div>}
          <p className="mt-8 text-center text-[10px] text-[#a1aaa3]">EGAI.SHOP · نسخة تجريبية للوحة التحكم</p>
        </section>
      </div>

      {notice && <div className="fixed bottom-5 left-5 z-[70] flex items-center gap-2 rounded-xl bg-[#173f32] px-4 py-3 text-xs font-bold text-white shadow-xl"><CheckCircle2 size={16}/>{notice}</div>}

      {modal && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#14221b]/45 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}><form onSubmit={saveProduct} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><div><h2 className="text-lg font-black">{editing?'تعديل المنتج':'إضافة منتج جديد'}</h2><p className="mt-1 text-xs text-[#8c9890]">أدخل بيانات المنتج الأساسية.</p></div><button type="button" onClick={()=>setModal(false)} className="rounded-xl bg-[#f3f5f1] p-2 text-[#65746b]"><X size={18}/></button></div><label className="mt-6 block text-xs font-bold text-[#65746b]">اسم المنتج</label><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="مثال: ساعة كلاسيكية" className="mt-2 w-full rounded-xl border border-[#e2e7df] px-4 py-3 text-sm outline-none focus:border-[#71977b]"/><div className="mt-4 grid grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-[#65746b]">السعر (ج.م)</label><input required min="0.01" type="number" step="0.01" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} placeholder="1250" className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]"/></div><div><label className="block text-xs font-bold text-[#65746b]">الكمية المتاحة</label><input required min="0" type="number" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})} placeholder="10" className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]"/></div></div><div className="mt-4 grid grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-[#65746b]">القسم</label><input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]"/></div><div><label className="block text-xs font-bold text-[#65746b]">رمز المنتج</label><input value={form.emoji} onChange={e=>setForm({...form,emoji:e.target.value})} className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]"/></div></div><label className="mt-4 block text-xs font-bold text-[#65746b]">حالة المنتج</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value as 'نشط'|'مسودة'})} className="mt-2 w-full rounded-xl border border-[#e2e7df] bg-white px-3 py-3 text-sm outline-none"><option>نشط</option><option>مسودة</option></select><div className="mt-7 flex gap-3"><button type="button" onClick={()=>setModal(false)} className="flex-1 rounded-xl border border-[#e2e7df] py-3 text-xs font-bold text-[#68766d]">إلغاء</button><button type="submit" className="flex-1 rounded-xl bg-[#173f32] py-3 text-xs font-black text-white">{editing?'حفظ التعديلات':'إضافة المنتج'}</button></div></form></div>}
    </main>
  );
}

function ProductsTable({ products, onEdit, onDelete, compact = false, query, setQuery }: { products: Product[]; onEdit: (p: Product)=>void; onDelete: (id:number)=>void; compact?: boolean; query?: string; setQuery?: (v:string)=>void }) {
  return <article className="mt-6 overflow-hidden rounded-2xl border border-[#e8ebe5] bg-white"><div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="text-sm font-black">{compact?'منتجاتك':'كل المنتجات'}</h2><p className="mt-1 text-[10px] text-[#929d95]">{products.length} منتجات · بيانات تجريبية</p></div>{!compact&&<div className="flex w-full gap-2 sm:w-auto"><div className="flex flex-1 items-center gap-2 rounded-xl border border-[#e8ebe5] px-3 sm:w-64"><Search size={15} className="text-[#9aa49d]"/><input value={query||''} onChange={e=>setQuery?.(e.target.value)} placeholder="ابحث عن منتج..." className="w-full py-2.5 text-xs outline-none"/></div><button className="rounded-xl border border-[#e8ebe5] p-3 text-[#758279]" aria-label="تصفية"><SlidersHorizontal size={15}/></button></div>}</div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-right"><thead className="bg-[#f8f9f6] text-[10px] font-bold text-[#89958d]"><tr><th className="px-5 py-3">المنتج</th><th className="px-4 py-3">القسم</th><th className="px-4 py-3">السعر</th><th className="px-4 py-3">المخزون</th><th className="px-4 py-3">الحالة</th><th className="px-5 py-3">الإجراءات</th></tr></thead><tbody className="divide-y divide-[#f0f2ed]">{products.map(p=><tr key={p.id} className="text-xs"><td className="px-5 py-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f5f6f2] text-xl">{p.emoji}</span><b>{p.name}</b></div></td><td className="px-4 py-3 text-[#78857c]">{p.category}</td><td className="px-4 py-3 font-bold">{money(p.price)}</td><td className="px-4 py-3"><span className={p.stock===0?'font-bold text-red-600':p.stock<10?'font-bold text-[#b77b3b]':'text-[#65746b]'}>{p.stock} قطعة</span></td><td className="px-4 py-3"><span className={'rounded-full px-2.5 py-1 text-[10px] font-bold '+(p.status==='نشط'?'bg-[#eaf3e9] text-[#397451]':'bg-[#f3f1ec] text-[#8b8170]')}>{p.status}</span></td><td className="px-5 py-3"><div className="flex items-center gap-1"><button onClick={()=>onEdit(p)} className="rounded-lg p-2 text-[#6f7e73] hover:bg-[#edf3ec] hover:text-[#24543c]" aria-label="تعديل"><Pencil size={15}/></button><button onClick={()=>onDelete(p.id)} className="rounded-lg p-2 text-[#9c7770] hover:bg-red-50 hover:text-red-600" aria-label="حذف"><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>{products.length===0&&<p className="p-8 text-center text-xs text-[#8d9991]">لا توجد منتجات مطابقة للبحث.</p>}</article>;
}

function OrdersTable({ compact = false }: { compact?: boolean }) {
  const statusColor: Record<string,string> = { 'طلب جديد':'bg-[#f8eee2] text-[#a56d32]', 'قيد التجهيز':'bg-[#edf2e9] text-[#5b7b4f]', 'تم الشحن':'bg-[#eaf0f6] text-[#557b9b]', 'تم التسليم':'bg-[#eaf3e9] text-[#397451]' };
  return <article className="mt-6 overflow-hidden rounded-2xl border border-[#e8ebe5] bg-white"><div className="flex items-center justify-between p-5"><div><h2 className="text-sm font-black">{compact?'أحدث الطلبات':'كل الطلبات'}</h2><p className="mt-1 text-[10px] text-[#929d95]">آخر الطلبات الواردة إلى متجرك · بيانات تجريبية</p></div><button className="text-[10px] font-bold text-[#a8753e]">عرض الكل <ArrowUpLeft size={12} className="inline"/></button></div><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-right"><thead className="bg-[#f8f9f6] text-[10px] font-bold text-[#89958d]"><tr><th className="px-5 py-3">رقم الطلب</th><th className="px-4 py-3">العميل</th><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">الإجمالي</th><th className="px-5 py-3">الحالة</th></tr></thead><tbody className="divide-y divide-[#f0f2ed]">{orders.slice(0,compact?3:orders.length).map(o=><tr key={o.id} className="text-xs"><td className="px-5 py-4 font-black">{o.id}</td><td className="px-4 py-4 text-[#65746b]">{o.customer}</td><td className="px-4 py-4 text-[#8b978f]">{o.date}</td><td className="px-4 py-4 font-bold">{money(o.total)}</td><td className="px-5 py-4"><span className={'rounded-full px-2.5 py-1 text-[10px] font-bold '+statusColor[o.status]}>{o.status}</span></td></tr>)}</tbody></table></div></article>;
}
