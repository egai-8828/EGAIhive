'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Heart, Minus, Plus, Search, ShoppingBag, ShoppingCart, Store, Truck, X } from 'lucide-react';

type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  stock: number;
  status: 'نشط' | 'مسودة';
  emoji: string;
};
type CartLine = { product: Product; quantity: number };

const fallbackProducts: Product[] = [
  { id: 1, name: 'ساعة كلاسيكية', category: 'إكسسوارات', price: 1250, stock: 18, status: 'نشط', emoji: '⌚' },
  { id: 2, name: 'حقيبة يومية', category: 'حقائب', price: 890, stock: 7, status: 'نشط', emoji: '👜' },
  { id: 3, name: 'سماعة لاسلكية', category: 'إلكترونيات', price: 1490, stock: 0, status: 'مسودة', emoji: '🎧' },
  { id: 4, name: 'نظارة شمسية', category: 'إكسسوارات', price: 650, stock: 24, status: 'نشط', emoji: '🕶️' },
];
const formatMoney = (amount: number) => amount.toLocaleString('en-US') + ' ج.م';

export function Storefront() {
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [category, setCategory] = useState('الكل');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderDone, setOrderDone] = useState(false);
  const [customer, setCustomer] = useState({ name: '', phone: '', address: '' });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('egai-shop-demo-products');
      if (saved) {
        const parsed = JSON.parse(saved) as Product[];
        if (Array.isArray(parsed)) setProducts(parsed);
      }
    } catch {
      // Keep the sample products if local demo data is unavailable.
    }
  }, []);

  const activeProducts = products.filter((product) => product.status === 'نشط' && product.stock > 0);
  const categories = ['الكل', ...Array.from(new Set(activeProducts.map((product) => product.category)))];
  const visibleProducts = useMemo(
    () => activeProducts.filter((product) =>
      (category === 'الكل' || product.category === category) &&
      (product.name + ' ' + product.category).toLowerCase().includes(query.toLowerCase())
    ),
    [activeProducts, category, query]
  );
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);

  const addToCart = (product: Product) => {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) => line.product.id === product.id
          ? { ...line, quantity: Math.min(line.quantity + 1, product.stock) }
          : line);
      }
      return [...current, { product, quantity: 1 }];
    });
    setSelected(null);
    setCartOpen(true);
  };

  const changeQuantity = (id: number, delta: number) => {
    setCart((current) => current
      .map((line) => line.product.id === id
        ? { ...line, quantity: Math.min(line.product.stock, line.quantity + delta) }
        : line)
      .filter((line) => line.quantity > 0));
  };

  const submitOrder = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCheckoutOpen(false);
    setCartOpen(false);
    setOrderDone(true);
    setCart([]);
    setCustomer({ name: '', phone: '', address: '' });
  };

  return (
    <main dir="rtl" className="min-h-screen bg-[#fbfaf8] text-[#192820]">
      <header className="sticky top-0 z-30 border-b border-[#e9e9e2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 md:px-8">
          <a href="/store/ahmed" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#173f32] text-white"><Store size={19}/></span>
            <span><b className="block text-sm font-black">متجر أحمد</b><small className="text-[10px] text-[#89958d]">اختيارات تستاهلها</small></span>
          </a>
          <nav className="hidden items-center gap-7 text-xs font-bold text-[#68766d] md:flex">
            <a href="#products" className="hover:text-[#173f32]">المنتجات</a>
            <a href="#about" className="hover:text-[#173f32]">عن المتجر</a>
            <a href="#shipping" className="hover:text-[#173f32]">الشحن والاستبدال</a>
          </nav>
          <button onClick={() => setCartOpen(true)} className="relative flex items-center gap-2 rounded-xl bg-[#173f32] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#24543c]">
            <ShoppingBag size={16}/> السلة
            {cartCount > 0 && <span className="absolute -left-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d18a43] px-1 text-[10px]">{cartCount}</span>}
          </button>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-[1.05fr_.95fr] md:items-center md:px-8 md:py-16">
        <div className="order-2 md:order-1">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#edf3eb] px-3 py-2 text-[10px] font-black text-[#397451]"><span className="h-2 w-2 rounded-full bg-[#5b9b6d]"/> مجموعة مختارة بعناية</span>
          <h1 className="mt-5 max-w-xl text-4xl font-black leading-[1.35] tracking-tight md:text-5xl">تفاصيل صغيرة، <span className="text-[#c38445]">فرق كبير.</span></h1>
          <p className="mt-4 max-w-lg text-sm leading-8 text-[#78847b]">اكتشف منتجات تجمع بين الجودة والشكل العملي. اختار اللي يناسبك واطلبه بسهولة.</p>
          <a href="#products" className="mt-7 inline-flex items-center gap-3 rounded-xl bg-[#173f32] px-6 py-3.5 text-xs font-black text-white shadow-lg shadow-[#173f32]/10 hover:-translate-y-0.5">تسوق المنتجات <ArrowLeft size={15}/></a>
          <div className="mt-9 flex flex-wrap gap-6 text-[10px] font-bold text-[#718077]"><span className="flex items-center gap-2"><Truck size={15}/> شحن لكل المحافظات</span><span className="flex items-center gap-2"><Check size={15}/> جودة مضمونة</span></div>
        </div>
        <div className="order-1 relative flex min-h-[260px] items-center justify-center overflow-hidden rounded-[2rem] bg-[#e9eee5] p-8 md:order-2 md:min-h-[390px]">
          <div className="absolute -left-10 -top-12 h-52 w-52 rounded-full bg-[#d9e4d5]"/>
          <div className="absolute -bottom-20 -right-12 h-64 w-64 rounded-full bg-[#d8e1d5]"/>
          <div className="relative grid grid-cols-2 gap-3">
            <div className="flex h-36 w-32 -translate-y-5 items-center justify-center rounded-3xl border border-white/70 bg-white/75 text-6xl shadow-xl shadow-[#344a36]/10 md:h-48 md:w-40 md:text-7xl">⌚</div>
            <div className="mt-10 flex h-36 w-32 items-center justify-center rounded-3xl border border-white/70 bg-[#f6eee4] text-6xl shadow-xl shadow-[#344a36]/10 md:h-48 md:w-40 md:text-7xl">👜</div>
            <div className="flex h-28 w-32 items-center justify-center rounded-3xl border border-white/70 bg-[#f5f2eb] text-5xl shadow-xl shadow-[#344a36]/10 md:h-36 md:w-40 md:text-6xl">🕶️</div>
            <div className="mt-5 flex h-28 w-32 items-center justify-center rounded-3xl border border-white/70 bg-white/75 text-5xl shadow-xl shadow-[#344a36]/10 md:h-36 md:w-40 md:text-6xl">🎧</div>
          </div>
          <span className="absolute bottom-5 right-5 rounded-full bg-white/80 px-4 py-2 text-[10px] font-black text-[#536458]">اختيارات الأسبوع</span>
        </div>
      </section>

      <section id="products" className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-16 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e8ebe5] pb-5">
          <div><p className="text-[10px] font-black tracking-widest text-[#c38445]">OUR COLLECTION</p><h2 className="mt-2 text-2xl font-black">منتجات المتجر</h2><p className="mt-1 text-xs text-[#8a958d]">اختار منتجك المفضل من مجموعتنا.</p></div>
          <label className="flex w-full items-center gap-2 rounded-xl border border-[#e5e9e1] bg-white px-3 py-2.5 sm:w-60"><Search size={15} className="text-[#99a39b]"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن منتج..." className="w-full bg-transparent text-xs outline-none placeholder:text-[#a5aea7]"/></label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={'rounded-full px-4 py-2 text-[11px] font-bold transition ' + (category === item ? 'bg-[#173f32] text-white' : 'bg-white text-[#718077] ring-1 ring-[#e8ebe5] hover:bg-[#f1f4ef]')}>{item}</button>)}</div>
        {visibleProducts.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleProducts.map((product) => <article key={product.id} className="group overflow-hidden rounded-2xl border border-[#e8ebe5] bg-white transition hover:-translate-y-1 hover:shadow-xl hover:shadow-[#253d2b]/[0.06]">
            <button onClick={() => setSelected(product)} className="relative flex h-52 w-full items-center justify-center overflow-hidden bg-[#f1f3ed] text-7xl transition group-hover:bg-[#e9eee5]" aria-label={'عرض ' + product.name}>
              <span className="transition duration-300 group-hover:scale-110">{product.emoji || '📦'}</span>
              <span className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[9px] font-bold text-[#748178]">{product.category}</span>
              <span className="absolute bottom-3 left-3 rounded-full bg-white/90 p-2 text-[#738077]"><Heart size={15}/></span>
            </button>
            <div className="p-4"><button onClick={() => setSelected(product)} className="text-right text-sm font-black hover:text-[#477453]">{product.name}</button><div className="mt-3 flex items-center justify-between"><b className="text-sm tabular-nums">{formatMoney(product.price)}</b><button onClick={() => addToCart(product)} className="flex items-center gap-2 rounded-lg bg-[#edf3eb] px-3 py-2 text-[10px] font-black text-[#32664d] hover:bg-[#dfeadd]"><Plus size={13}/> أضف للسلة</button></div></div>
          </article>)}
        </div> : <div className="mt-8 rounded-2xl border border-dashed border-[#dce3d9] bg-white p-12 text-center text-sm font-bold text-[#87938a]">مفيش منتجات مطابقة لبحثك.</div>}
      </section>

      <section id="about" className="border-y border-[#e8ebe5] bg-white py-12"><div className="mx-auto grid max-w-7xl gap-8 px-4 md:grid-cols-3 md:px-8"><div><b className="text-sm">اختيارات مدروسة</b><p className="mt-2 text-xs leading-6 text-[#87938a]">منتجات عملية بتفاصيل بسيطة وجودة نهتم بيها.</p></div><div id="shipping"><b className="text-sm">توصيل سهل</b><p className="mt-2 text-xs leading-6 text-[#87938a]">تفاصيل الشحن وموعد التوصيل يتم تأكيدها معاك بعد الطلب.</p></div><div><b className="text-sm">مساعدة وقت ما تحتاج</b><p className="mt-2 text-xs leading-6 text-[#87938a]">تواصل مع المتجر للاستفسار عن أي منتج قبل الشراء.</p></div></div></section>
      <footer className="bg-[#173f32] px-4 py-8 text-center text-white"><b className="text-lg font-black">متجر أحمد</b><p className="mt-2 text-[10px] text-[#cbd9cf]">متجر مستقل على EGAI.SHOP</p><p className="mt-5 text-[9px] text-[#a8bcae]">Powered by EGAI.SHOP · نسخة تجريبية</p></footer>

      {cartOpen && <div className="fixed inset-0 z-50 flex justify-start bg-[#14221b]/45" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
        <aside className="flex h-full w-full max-w-md flex-col bg-white p-5 shadow-2xl"><div className="flex items-center justify-between border-b border-[#e8ebe5] pb-4"><div><h2 className="font-black">سلة المشتريات</h2><p className="mt-1 text-[10px] text-[#89958d]">{cartCount} منتج</p></div><button onClick={() => setCartOpen(false)} className="rounded-xl bg-[#f2f4ef] p-2"><X size={18}/></button></div>
          <div className="flex-1 space-y-4 overflow-y-auto py-5">{cart.length ? cart.map((line) => <div key={line.product.id} className="flex gap-3"><div className="flex h-20 w-20 items-center justify-center rounded-xl bg-[#f1f3ed] text-4xl">{line.product.emoji}</div><div className="min-w-0 flex-1"><b className="text-xs">{line.product.name}</b><p className="mt-2 text-xs font-bold">{formatMoney(line.product.price)}</p><div className="mt-2 inline-flex items-center gap-3 rounded-lg bg-[#f4f5f1] p-1"><button onClick={() => changeQuantity(line.product.id, -1)} className="p-1"><Minus size={12}/></button><span className="text-xs font-bold">{line.quantity}</span><button onClick={() => changeQuantity(line.product.id, 1)} disabled={line.quantity >= line.product.stock} className="p-1 disabled:opacity-30"><Plus size={12}/></button></div></div><button onClick={() => setCart((current) => current.filter((item) => item.product.id !== line.product.id))} className="self-start text-[#a1aaa3] hover:text-red-500"><X size={15}/></button></div>) : <div className="py-16 text-center"><ShoppingCart size={30} className="mx-auto text-[#b1bbb2]"/><p className="mt-3 text-sm font-bold">السلة لسه فاضية</p><p className="mt-1 text-xs text-[#929d95]">ضيف منتجات عشان تكمل طلبك.</p></div>}</div>
          <div className="border-t border-[#e8ebe5] pt-4"><div className="flex justify-between text-sm"><span className="text-[#7d8980]">الإجمالي</span><b>{formatMoney(subtotal)}</b></div><p className="mt-2 text-[10px] text-[#9aa49d]">الشحن يتم تحديده عند تأكيد الطلب.</p><button disabled={!cart.length} onClick={() => { setCartOpen(false); setCheckoutOpen(true); }} className="mt-4 w-full rounded-xl bg-[#173f32] py-3.5 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-40">إتمام الطلب</button></div>
        </aside>
      </div>}

      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14221b]/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><div className="relative grid w-full max-w-2xl overflow-hidden rounded-3xl bg-white md:grid-cols-2"><button onClick={() => setSelected(null)} className="absolute left-3 top-3 z-10 rounded-full bg-white p-2 shadow"><X size={17}/></button><div className="flex min-h-64 items-center justify-center bg-[#f1f3ed] text-8xl">{selected.emoji}</div><div className="p-7"><span className="text-[10px] font-bold text-[#c38445]">{selected.category}</span><h2 className="mt-3 text-xl font-black">{selected.name}</h2><p className="mt-4 text-sm leading-7 text-[#87938a]">منتج مختار بعناية. أضفه إلى سلة المشتريات لإكمال طلبك.</p><b className="mt-6 block text-xl">{formatMoney(selected.price)}</b><button onClick={() => addToCart(selected)} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#173f32] py-3 text-xs font-black text-white"><ShoppingBag size={15}/> أضف إلى السلة</button></div></div></div>}

      {checkoutOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#14221b]/50 p-4"><form onSubmit={submitOrder} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><div><h2 className="text-lg font-black">بيانات التوصيل</h2><p className="mt-1 text-[10px] text-[#89958d]">املأ البيانات عشان نكمل الطلب التجريبي.</p></div><button type="button" onClick={() => setCheckoutOpen(false)} className="rounded-xl bg-[#f2f4ef] p-2"><X size={17}/></button></div><label className="mt-5 block text-xs font-bold">الاسم بالكامل</label><input required value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]" placeholder="اسمك"/><label className="mt-4 block text-xs font-bold">رقم الموبايل</label><input required type="tel" pattern="[0-9+()\\-\\s]{8,20}" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} className="mt-2 w-full rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]" placeholder="01xxxxxxxxx" dir="ltr"/><label className="mt-4 block text-xs font-bold">عنوان التوصيل</label><textarea required value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} rows={3} className="mt-2 w-full resize-none rounded-xl border border-[#e2e7df] px-3 py-3 text-sm outline-none focus:border-[#71977b]" placeholder="المحافظة، المنطقة، الشارع..."/><div className="mt-5 flex justify-between border-t border-[#e8ebe5] pt-4 text-sm"><span className="text-[#7d8980]">إجمالي المنتجات</span><b>{formatMoney(subtotal)}</b></div><button type="submit" className="mt-4 w-full rounded-xl bg-[#173f32] py-3.5 text-xs font-black text-white">تأكيد الطلب التجريبي</button><p className="mt-3 text-center text-[9px] leading-5 text-[#9aa49d]">نسخة عرض فقط: لن يتم إرسال البيانات أو حفظ الطلب على خادم.</p></form></div>}

      {orderDone && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14221b]/50 p-4"><div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#eaf3e9] text-[#397451]"><Check size={27}/></span><h2 className="mt-5 text-xl font-black">تمت تجربة الطلب بنجاح!</h2><p className="mt-2 text-xs leading-6 text-[#87938a]">دي شاشة تأكيد تجريبية. الطلب مش بيتسجل فعلياً لأننا لسه ما ربطناش قاعدة البيانات.</p><button onClick={() => setOrderDone(false)} className="mt-6 w-full rounded-xl bg-[#173f32] py-3 text-xs font-black text-white">العودة للمتجر</button></div></div>}
    </main>
  );
}
