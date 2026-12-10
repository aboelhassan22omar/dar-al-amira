"use client";

import Link from "next/link";
import {
  ChartNoAxesCombined,
  ChevronLeft,
  ClipboardList,
  PackageCheck,
  PackagePlus,
  PackageX,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type DashboardData = {
  revenueToday: number;
  ordersToday: number;
  visitorsToday: number;
  revenueTotal: number;
  ordersTotal: number;
  averageOrderValue: number;
  pending: number;
  inFulfilment: number;
  transfersToReview: number;
  lowStockCount: number;
  revenueSeries: Array<{ date: string; total: number }>;
  recentOrders: Array<{
    id: string;
    number: string;
    customerName: string;
    total: number;
    status: string;
    createdAt: string;
  }>;
  topProducts: Array<{ productId: string; name: string; quantity: number }>;
};

const money = (piasters: number) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(
    piasters / 100,
  );
const num = (n: number) => new Intl.NumberFormat("ar-EG").format(n);
const dayLabel = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-EG", { weekday: "short" }).format(new Date(y!, m! - 1, d!));
};

/** Same words the orders page uses, so a badge here reads the same there. */
const statusLabel: Record<string, string> = {
  PENDING: "قيد الانتظار",
  CONFIRMED: "مؤكد",
  PREPARING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  CANCELLED: "ملغي",
  RETURNED: "مرتجع",
};
const statusTone = (status: string) =>
  status === "DELIVERED" ? "active" : status === "CANCELLED" || status === "RETURNED" ? "danger" : "pending";

type Need = { href: string; icon: LucideIcon; count: number; label: string; none: string };

/**
 * The owner's first screen (2026-12-10): what happened today, what is waiting on her, and a short way
 * to the pages she uses most. Real numbers only; an empty store shows calm empty states.
 */
export default function Dashboard() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${api}/v1/admin/dashboard`, { credentials: "include" });
      if (!response.ok) throw new Error(String(response.status));
      setData((await response.json()) as DashboardData);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api]);

  useEffect(() => {
    void load();
    // Fresh numbers when she comes back to the tab, and once a minute while it is open.
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const loading = data === null;
  const value = (text: string) => (loading ? "…" : text);

  const needs: Need[] = data
    ? [
        {
          href: "/orders",
          icon: ClipboardList,
          count: data.pending,
          label: data.pending === 1 ? "طلب جديد مستني تأكيدك" : "طلبات جديدة مستنية تأكيدك",
          none: "مفيش طلبات جديدة مستنية تأكيد",
        },
        {
          href: "/orders",
          icon: Wallet,
          count: data.transfersToReview,
          label: data.transfersToReview === 1 ? "تحويل مستني تراجعيه" : "تحويلات مستنية تراجعيها",
          none: "مفيش تحويلات مستنية مراجعة",
        },
        {
          href: "/orders",
          icon: PackageCheck,
          count: data.inFulfilment,
          label: "طلبات متأكدة ولسه ماتشحنتش",
          none: "مفيش طلبات مستنية شحن",
        },
        {
          href: "/products",
          icon: PackageX,
          count: data.lowStockCount,
          label: "مقاسات قربت تخلص أو خلصت",
          none: "المخزون كويس",
        },
      ]
    : [];
  const waiting = needs.filter((need) => need.count > 0).length;

  const series = data?.revenueSeries ?? [];
  const weekTotal = series.reduce((sum, day) => sum + day.total, 0);
  const maxDay = Math.max(1, ...series.map((day) => day.total));
  const todayKey = series.at(-1)?.date;

  return (
    <>
      <header className="topbar ov-topbar">
        <div>
          <small>{new Intl.DateTimeFormat("ar-EG", { dateStyle: "full" }).format(new Date())}</small>
          <h1>أهلًا، ده حال المتجر النهارده</h1>
        </div>
        <nav className="ov-links" aria-label="روابط سريعة">
          <Link className="btn btn-primary" href="/products/new">
            <PackagePlus size={18} /> منتج جديد
          </Link>
          <Link className="btn btn-secondary" href="/orders">
            <ClipboardList size={18} /> الطلبات
          </Link>
          <Link className="btn btn-secondary" href="/analytics">
            <ChartNoAxesCombined size={18} /> الإحصائيات
          </Link>
        </nav>
      </header>

      {failed && (
        <p className="form-error ov-error">
          الأرقام ماتحمّلتش.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            جرّبي تاني
          </button>
        </p>
      )}

      <section className="card ov-today" aria-label="النهارده" aria-busy={loading}>
        <h2>النهارده</h2>
        <dl>
          <div>
            <dt>طلبات جديدة</dt>
            <dd>{value(num(data?.ordersToday ?? 0))}</dd>
          </div>
          <div>
            <dt>المبيعات</dt>
            <dd>{value(money(data?.revenueToday ?? 0))}</dd>
          </div>
          <div>
            <dt>زوار المتجر</dt>
            <dd>{value(num(data?.visitorsToday ?? 0))}</dd>
          </div>
        </dl>
      </section>

      <div className="ov-grid">
        <section className="card ov-needs">
          <h2>محتاج منك</h2>
          {loading ? (
            <p className="ov-empty">{failed ? "—" : "لحظة…"}</p>
          ) : (
            <>
              {waiting === 0 && <p className="ov-calm">مفيش حاجة مستنياكي دلوقتي.</p>}
              <ul>
                {needs.map((need) => {
                  const Icon = need.icon;
                  const on = need.count > 0;
                  return (
                    <li key={need.label}>
                      <Link href={need.href} className={on ? "is-on" : undefined}>
                        <Icon size={20} aria-hidden />
                        <span>
                          {on && <b>{num(need.count)}</b>} {on ? need.label : need.none}
                        </span>
                        <ChevronLeft size={18} aria-hidden className="ov-chevron" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <section className="card ov-week">
          <div className="ov-head">
            <h2>مبيعات آخر ٧ أيام</h2>
            {!loading && weekTotal > 0 && <strong>{money(weekTotal)}</strong>}
          </div>
          {loading ? (
            <p className="ov-empty">لحظة…</p>
          ) : weekTotal === 0 ? (
            <p className="ov-empty">لسه مفيش مبيعات في آخر ٧ أيام. أول طلب هيظهر هنا.</p>
          ) : (
            <div className="bars ov-bars" role="img" aria-label={`مبيعات آخر ٧ أيام: ${money(weekTotal)}`}>
              {series.map((day) => (
                <div
                  className={`bar${day.date === todayKey ? " is-today" : ""}`}
                  key={day.date}
                  title={money(day.total)}
                >
                  <i style={{ height: `${day.total ? Math.max(4, Math.round((day.total / maxDay) * 100)) : 0}%` }} />
                  <small>{day.date === todayKey ? "النهارده" : dayLabel(day.date)}</small>
                </div>
              ))}
            </div>
          )}
          {!loading && (data?.ordersTotal ?? 0) > 0 && (
            <p className="ov-total">
              من الأول: {num(data!.ordersTotal)} طلب بـ {money(data!.revenueTotal)}، ومتوسط الطلب{" "}
              {money(data!.averageOrderValue)}
            </p>
          )}
        </section>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="ov-head">
            <h2>آخر الطلبات</h2>
            <Link href="/orders" className="ov-more">
              كل الطلبات <ChevronLeft size={16} aria-hidden />
            </Link>
          </div>
          {loading ? (
            <p className="ov-empty">لحظة…</p>
          ) : data!.recentOrders.length === 0 ? (
            <p className="ov-empty">لسه مفيش طلبات. أول ما زبونة تطلب هيظهر هنا.</p>
          ) : (
            <div className="table-wrap">
              <table className="table ov-orders">
                <thead>
                  <tr>
                    <th>رقم الطلب</th>
                    <th>العميلة</th>
                    <th>الإجمالي</th>
                    <th>الحالة</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link href="/orders" className="ov-order-link">
                          {order.number}
                        </Link>
                      </td>
                      <td>{order.customerName}</td>
                      <td className="ov-num">{money(order.total)}</td>
                      <td>
                        <span className={`badge ${statusTone(order.status)}`}>
                          {statusLabel[order.status] ?? order.status}
                        </span>
                      </td>
                      <td>
                        {new Intl.DateTimeFormat("ar-EG", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        }).format(new Date(order.createdAt))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside className="card ov-top">
          <h2>الأكتر طلبًا</h2>
          {loading ? (
            <p className="ov-empty">لحظة…</p>
          ) : data!.topProducts.length === 0 ? (
            <p className="ov-empty">لسه مفيش قطع اتباعت.</p>
          ) : (
            <ol>
              {data!.topProducts.slice(0, 5).map((product) => (
                <li key={product.productId}>
                  <span>{product.name}</span>
                  <b>{num(product.quantity)} قطعة</b>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </>
  );
}
