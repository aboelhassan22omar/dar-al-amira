"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

type Row = { key: string; count: number };
type Behaviour = {
  totals: {
    visitors: number;
    pageViews: number;
    productViews: number;
    addToCart: number;
    checkouts: number;
    purchases: number;
    searches: number;
    whatsappClicks: number;
  };
  daily: { date: string; views: number; visitors: number }[];
  topPages: Row[];
  topProducts: { productId: string; name: string; slug: string | null; views: number; addedToCart: number }[];
  topClicks: Row[];
  topCategories: Row[];
  searches: Row[];
  searchesWithoutResults: Row[];
  devices: Row[];
  sources: Row[];
  recent: { name: string; path: string; label: string | null; visitor: string | null; at: string }[];
};
type Sales = {
  totals: { revenue: number; orders: number };
  topProducts: { name: string; quantity: number; revenue: number }[];
  byGovernorate: { governorate: string; orders: number; revenue: number }[];
};

const RANGES = [
  [1, "النهارده"],
  [7, "آخر 7 أيام"],
  [30, "آخر 30 يوم"],
  [90, "آخر 3 شهور"],
] as const;

const EVENT_LABEL: Record<string, string> = {
  page_view: "فتحت صفحة",
  product_view: "شافت منتج",
  product_card_click: "داست على منتج",
  category_view: "فتحت قسم",
  add_to_cart: "أضافت للسلة",
  begin_checkout: "بدأت الطلب",
  purchase: "أكدت طلب",
  search: "بحثت عن",
  search_no_results: "بحثت ومفيش نتيجة",
  whatsapp_click: "داست على واتساب",
  click: "داست على",
};

const PAGE_LABEL = (path: string) =>
  path === "/"
    ? "الرئيسية"
    : path === "/products"
      ? "المجموعة"
      : path === "/cart"
        ? "السلة"
        : path === "/checkout"
          ? "إتمام الطلب"
          : path.startsWith("/checkout/success")
            ? "تم الطلب"
            : path.startsWith("/products/")
              ? `منتج: ${safeDecode(path.slice(10))}`
              : path === "/search"
                ? "البحث"
                : path;

const money = (piasters: number) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(piasters / 100);
const num = (n: number) => new Intl.NumberFormat("ar-EG").format(n);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default function Analytics() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [days, setDays] = useState<number>(7);
  const [data, setData] = useState<Behaviour | null>(null);
  const [sales, setSales] = useState<Sales | null>(null);
  const [message, setMessage] = useState("جارٍ التحميل...");

  const load = useCallback(async () => {
    const [b, s] = await Promise.all([
      fetch(`${api}/v1/admin/analytics/behaviour?days=${days}`, { credentials: "include" }),
      fetch(`${api}/v1/admin/analytics?days=${days}`, { credentials: "include" }),
    ]);
    if (b.status === 401) {
      setMessage("سجّلي الدخول لعرض الإحصائيات");
      return;
    }
    if (!b.ok) {
      setMessage("مقدرناش نجيب الإحصائيات. جرّبي تاني.");
      return;
    }
    setData(await b.json());
    if (s.ok) setSales(await s.json());
    setMessage("");
  }, [api, days]);

  useEffect(() => {
    void load();
    // The live feed refreshes itself every 20 seconds.
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const t = data?.totals;
  const peak = Math.max(1, ...(data?.daily.map((d) => d.views) ?? [1]));

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الإحصائيات</h1>
          <small>مين دخل الموقع، شاف إيه، داس على إيه، وبيدوّر على إيه</small>
        </div>
        <div className="options">
          {RANGES.map(([value, label]) => (
            <button key={value} className={`option ${days === value ? "selected" : ""}`} onClick={() => setDays(value)}>
              {label}
            </button>
          ))}
          <button className="option" onClick={() => void load()} aria-label="تحديث">
            <RefreshCw size={16} />
          </button>
        </div>
      </header>

      {!t ? (
        <section className="card empty-cell">{message}</section>
      ) : (
        <>
          <section className="metrics">
            <Metric label="زوار" value={num(t.visitors)} />
            <Metric label="صفحات اتفتحت" value={num(t.pageViews)} />
            <Metric label="مشاهدات منتجات" value={num(t.productViews)} />
            <Metric label="إضافة للسلة" value={num(t.addToCart)} hint={`${pct(t.addToCart, t.productViews)} من المشاهدات`} />
            <Metric label="طلبات اتأكدت" value={num(t.purchases)} hint={`${pct(t.purchases, t.visitors)} من الزوار`} />
            <Metric label="المبيعات" value={sales ? money(sales.totals.revenue) : "—"} />
          </section>

          <section className="card">
            <h2>الزيارات يوم بيوم</h2>
            <div className="bars" role="img" aria-label="عدد الصفحات المفتوحة كل يوم">
              {data.daily.map((d) => (
                <div key={d.date} className="bar" title={`${d.date}: ${d.views} صفحة، ${d.visitors} زائر`}>
                  <i style={{ height: `${(d.views / peak) * 100}%` }} />
                  <small>{new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "numeric" }).format(new Date(d.date))}</small>
                </div>
              ))}
            </div>
          </section>

          <div className="dashboard-grid">
            <section className="card">
              <h2>أكتر المنتجات اللي اتشافت</h2>
              <table className="table">
                <thead>
                  <tr><th>المنتج</th><th>مشاهدات</th><th>أضافوه للسلة</th></tr>
                </thead>
                <tbody>
                  {data.topProducts.map((p) => (
                    <tr key={p.productId}><td>{p.name}</td><td>{num(p.views)}</td><td>{num(p.addedToCart)}</td></tr>
                  ))}
                  {!data.topProducts.length && <tr><td colSpan={3} className="empty-cell">لسه مفيش مشاهدات</td></tr>}
                </tbody>
              </table>
            </section>
            <List title="أكتر حاجة بيدوسوا عليها" rows={data.topClicks} empty="لسه مفيش ضغطات" />
            <List title="أكتر الصفحات اللي بيفتحوها" rows={data.topPages.map((r) => ({ ...r, key: PAGE_LABEL(r.key) }))} empty="لسه مفيش زيارات" />
            <List title="بيدوّروا على إيه" rows={data.searches} empty="لسه محدش بحث" />
            <List title="دوّروا ومالقوش" rows={data.searchesWithoutResults} empty="كل اللي اتبحث عنه موجود" hint="دي حاجات الناس عايزاها ومش عندك" />
            <List title="الأقسام اللي بيفتحوها" rows={data.topCategories} empty="لسه محدش فتح قسم" />
            <List title="بيدخلوا من إيه" rows={data.devices.map((r) => ({ ...r, key: r.key === "mobile" ? "موبايل" : "كمبيوتر" }))} empty="—" />
            <List title="جايين منين" rows={data.sources} empty="كلهم دخلوا مباشرة" />
            {sales && (
              <section className="card">
                <h2>الطلبات رايحة فين</h2>
                <table className="table">
                  <thead><tr><th>المحافظة</th><th>طلبات</th><th>المبيعات</th></tr></thead>
                  <tbody>
                    {sales.byGovernorate.map((g) => (
                      <tr key={g.governorate}><td>{g.governorate}</td><td>{num(g.orders)}</td><td>{money(g.revenue)}</td></tr>
                    ))}
                    {!sales.byGovernorate.length && <tr><td colSpan={3} className="empty-cell">لسه مفيش طلبات</td></tr>}
                  </tbody>
                </table>
              </section>
            )}
            {sales && (
              <section className="card">
                <h2>أكتر حاجة بتتباع</h2>
                <table className="table">
                  <thead><tr><th>المنتج</th><th>قطع</th><th>المبيعات</th></tr></thead>
                  <tbody>
                    {sales.topProducts.map((p) => (
                      <tr key={p.name}><td>{p.name}</td><td>{num(p.quantity)}</td><td>{money(p.revenue)}</td></tr>
                    ))}
                    {!sales.topProducts.length && <tr><td colSpan={3} className="empty-cell">لسه مفيش مبيعات</td></tr>}
                  </tbody>
                </table>
              </section>
            )}
          </div>

          <section className="card">
            <h2>بيحصل إيه دلوقتي على الموقع</h2>
            <small className="table-sub">آخر 60 حركة، وبتتحدث لوحدها كل دقيقة. كل زائر ليه رقم مختصر من غير أي بيانات شخصية.</small>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>الوقت</th><th>الزائر</th><th>عمل إيه</th><th>فين</th></tr></thead>
                <tbody>
                  {data.recent.map((e, i) => (
                    <tr key={`${e.at}-${i}`}>
                      <td>{new Intl.DateTimeFormat("ar-EG", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(e.at))}</td>
                      <td dir="ltr">#{e.visitor ?? "—"}</td>
                      <td>
                        {EVENT_LABEL[e.name] ?? e.name}
                        {e.label ? <strong> «{e.label}»</strong> : null}
                      </td>
                      <td>{PAGE_LABEL(e.path)}</td>
                    </tr>
                  ))}
                  {!data.recent.length && <tr><td colSpan={4} className="empty-cell">لسه محدش دخل</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small className="table-sub">{hint}</small>}
    </div>
  );
}

function List({ title, rows, empty, hint }: { title: string; rows: Row[]; empty: string; hint?: string }) {
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="card">
      <h2>{title}</h2>
      {hint && <small className="table-sub">{hint}</small>}
      {rows.length ? (
        <ul className="rank">
          {rows.map((r) => (
            <li key={r.key}>
              <span className="rank-label">{r.key}</span>
              <span className="rank-bar"><i style={{ width: `${(r.count / top) * 100}%` }} /></span>
              <span className="rank-count">{num(r.count)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-cell">{empty}</p>
      )}
    </section>
  );
}

/** Paths come from visitors' browsers: a broken one must not break this page. */
function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
