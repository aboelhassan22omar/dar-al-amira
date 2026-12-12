"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, ImageOff, MessageCircle, Search, X } from "lucide-react";
import { whatsappUrl } from "@amira/validation/phone";

type Order = {
  id: string;
  number: string;
  customerName: string;
  phone: string;
  governorate: string;
  area: string;
  total: number;
  itemCount: number;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymentFee: number;
  hasPaymentProof: boolean;
  paymentProofAt?: string | null;
  createdAt: string;
};
type Detail = {
  recipientName: string | null;
  alternatePhone: string | null;
  addressLine: string;
  landmark: string | null;
  customerNotes: string | null;
  subtotal: number;
  discount: number;
  shipping: number;
  /** What the shipping offer took off (0 on orders placed before it). */
  shippingDiscount?: number;
  paymentFee: number;
  total: number;
  couponCode: string | null;
  paymentProofAt: string | null;
  items: { id: string; nameSnapshot: string; quantity: number; lineTotal: number; variantSnapshot: { colorNameAr?: string | null; size?: string | null } }[];
  history: { id: string; note: string | null; toStatus: string; createdAt: string }[];
};

const statuses = [
  ["", "الكل"],
  ["PENDING", "قيد الانتظار"],
  ["CONFIRMED", "مؤكد"],
  ["PREPARING", "قيد التجهيز"],
  ["SHIPPED", "تم الشحن"],
  ["DELIVERED", "تم التسليم"],
  ["RETURNED", "مُرتجع"],
  ["CANCELLED", "ملغي"],
] as const;
const METHOD: Record<string, string> = { cod: "عند الاستلام", vodafone_cash: "فودافون كاش", instapay: "إنستاباي" };
const PAYMENT: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "مستني الدفع", tone: "pending" },
  PAID: { label: "اتدفع", tone: "active" },
  FAILED: { label: "مدفعش", tone: "danger" },
  REFUNDED: { label: "اترجع", tone: "pending" },
};

const money = (piasters: number) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(piasters / 100);

export default function Orders() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [items, setItems] = useState<Order[]>([]);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("جارٍ تحميل الطلبات...");
  const [open, setOpen] = useState<string | null>(null);
  // /orders?q=<order number> (the link in a new-order notification) opens that order straight away.
  const [linked, setLinked] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (q) {
      setQuery(q);
      setLinked(q.toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (!linked) return;
    const match = items.find((order) => order.number.toUpperCase() === linked);
    if (match) {
      setOpen(match.id);
      setLinked(null);
    }
  }, [items, linked]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ limit: "100" });
    if (status) params.set("status", status);
    if (query) params.set("q", query);
    const response = await fetch(`${api}/v1/admin/orders?${params}`, { credentials: "include" });
    if (response.status === 401) {
      setMessage("سجّلي الدخول لعرض الطلبات");
      return;
    }
    const body = await response.json();
    setItems(body.items ?? []);
    setMessage((body.items?.length ?? 0) ? "" : "لا توجد طلبات مطابقة");
  }, [api, query, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    // New orders show up by themselves.
    const poll = window.setInterval(() => void load(), 30_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };
  }, [load]);

  const changeStatus = async (order: Order, next: string) => {
    const response = await fetch(`${api}/v1/admin/orders/${order.id}/status`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (response.ok) await load();
    else setMessage("لا يمكن نقل الطلب لهذه الحالة مباشرة");
  };

  const waitingPayment = items.filter((o) => o.paymentMethod !== "cod" && o.paymentStatus === "PENDING");

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الطلبات</h1>
          <small>كل طلب بيتأكد على الموقع بيظهر هنا لوحده. دوسي على الطلب عشان تشوفي العنوان والقطع وصورة التحويل.</small>
        </div>
      </header>
      {waitingPayment.length > 0 && (
        <p className="notice-bar">
          {waitingPayment.length} طلب بتحويل مستني تراجعي الدفع
          {waitingPayment.some((o) => o.hasPaymentProof) ? "، ومنهم اللي رفع صورة التحويل." : "."}
        </p>
      )}
      <section className="card">
        <div className="admin-toolbar">
          <label className="admin-search">
            <Search size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم الطلب أو اسم العميلة أو الهاتف" />
          </label>
          <div className="options">
            {statuses.map(([value, label]) => (
              <button key={value} className={`option ${status === value ? "selected" : ""}`} onClick={() => setStatus(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>رقم الطلب</th>
                <th>العميلة</th>
                <th>رايح فين</th>
                <th>الإجمالي</th>
                <th>الدفع</th>
                <th>الحالة</th>
                <th>التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => (
                <Fragment key={order.id}>
                  <tr className={`order-row ${open === order.id ? "is-open" : ""}`} onClick={() => setOpen(open === order.id ? null : order.id)}>
                    <td>
                      <button className="row-toggle" aria-expanded={open === order.id} aria-label={`تفاصيل الطلب ${order.number}`}>
                        <ChevronDown size={16} />
                      </button>
                      <strong dir="ltr">{order.number}</strong>
                      <small className="table-sub">{order.itemCount} قطعة</small>
                    </td>
                    <td>
                      {order.customerName}
                      <small className="table-sub" dir="ltr">{order.phone}</small>
                    </td>
                    <td>
                      {order.governorate}
                      <small className="table-sub">{order.area}</small>
                    </td>
                    <td>{money(order.total)}</td>
                    <td>
                      {METHOD[order.paymentMethod] ?? order.paymentMethod}
                      <small className="table-sub">
                        <span className={`badge ${PAYMENT[order.paymentStatus]?.tone ?? ""}`}>
                          {order.paymentMethod === "cod" && order.paymentStatus === "PENDING" ? "عند الاستلام" : PAYMENT[order.paymentStatus]?.label}
                        </span>
                        {order.hasPaymentProof && order.paymentStatus === "PENDING" ? " · فيه صورة تحويل" : ""}
                      </small>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select value={order.status} onChange={(e) => void changeStatus(order, e.target.value)}>
                        {statuses.slice(1).map(([value, label]) => (
                          <option value={value} key={value}>{label}</option>
                        ))}
                      </select>
                    </td>
                    <td>{new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(order.createdAt))}</td>
                  </tr>
                  {open === order.id && (
                    <tr className="order-detail-row">
                      <td colSpan={7}>
                        <OrderDetail api={api} order={order} onChanged={load} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={7} className="empty-cell">{message}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function OrderDetail({ api, order, onChanged }: { api: string; order: Order; onChanged: () => Promise<void> }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    void fetch(`${api}/v1/admin/orders/${order.id}`, { credentials: "include" })
      .then((r) => r.json())
      .then((body) => setDetail(body.order));
    if (order.hasPaymentProof)
      void fetch(`${api}/v1/admin/orders/${order.id}/payment-proof`, { credentials: "include" })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (blob) {
            url = URL.createObjectURL(blob);
            setProof(url);
          }
        });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
    // paymentProofAt too: a new screenshot uploaded while this panel is open is fetched again.
  }, [api, order.id, order.hasPaymentProof, order.paymentProofAt]);

  const decide = async (paymentStatus: "PAID" | "FAILED") => {
    setBusy(true);
    await fetch(`${api}/v1/admin/orders/${order.id}/payment`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paymentStatus }),
    });
    setBusy(false);
    await onChanged();
  };

  const notPaidText = `أهلاً ${order.customerName}، معاكي دار الأميرة 🌸\nبخصوص طلبك رقم ${order.number} بمبلغ ${money(order.total)}: لسه موصلناش التحويل.\nممكن تبعتيلنا صورة التحويل أو تحوّلي تاني؟ ولو محتاجة تدفعي عند الاستلام قوليلنا.`;
  const transfer = order.paymentMethod !== "cod";

  if (!detail) return <p className="empty-cell">بيحمّل التفاصيل...</p>;
  return (
    <div className="order-detail">
      <section>
        <h3>التوصيل</h3>
        <dl>
          <dt>اسم العميلة</dt><dd>{order.customerName}</dd>
          {detail.recipientName && (<><dt>اللي هيستلم</dt><dd>{detail.recipientName}</dd></>)}
          <dt>الموبايل</dt>
          <dd dir="ltr">
            {whatsappUrl(order.phone) ? (
              <a href={whatsappUrl(order.phone)!} target="_blank" rel="noreferrer" aria-label={`واتساب ${order.phone}`}>
                <MessageCircle size={14} /> {order.phone}
              </a>
            ) : (
              order.phone
            )}
          </dd>
          {detail.alternatePhone && (<><dt>موبايل تاني</dt><dd dir="ltr">{detail.alternatePhone}</dd></>)}
          <dt>المحافظة</dt><dd>{order.governorate}</dd>
          <dt>المنطقة</dt><dd>{order.area}</dd>
          <dt>العنوان</dt><dd>{detail.addressLine}</dd>
          {detail.landmark && (<><dt>علامة مميزة</dt><dd>{detail.landmark}</dd></>)}
          {detail.customerNotes && (<><dt>ملاحظات</dt><dd>{detail.customerNotes}</dd></>)}
        </dl>
      </section>
      <section>
        <h3>القطع</h3>
        <ul className="detail-items">
          {detail.items.map((item) => (
            <li key={item.id}>
              <span>
                {item.nameSnapshot}
                <small className="table-sub">
                  {[item.variantSnapshot?.colorNameAr, item.variantSnapshot?.size].filter(Boolean).join(" · ")} × {item.quantity}
                </small>
              </span>
              <b>{money(item.lineTotal)}</b>
            </li>
          ))}
        </ul>
        <dl className="totals">
          <dt>المنتجات</dt><dd>{money(detail.subtotal)}</dd>
          {detail.discount > 0 && (<><dt>خصم {detail.couponCode ?? ""}</dt><dd>− {money(detail.discount)}</dd></>)}
          <dt>الشحن</dt>
          <dd>
            {money(detail.shipping)}
            {(detail.shippingDiscount ?? 0) > 0 && (
              <small className="table-sub"> (بدل {money(detail.shipping + (detail.shippingDiscount ?? 0))}، عرض الشحن)</small>
            )}
          </dd>
          {detail.paymentFee > 0 && (<><dt>رسوم {METHOD[order.paymentMethod]}</dt><dd>{money(detail.paymentFee)}</dd></>)}
          <dt><b>الإجمالي</b></dt><dd><b>{money(detail.total)}</b></dd>
        </dl>
      </section>
      <section>
        <h3>الدفع: {METHOD[order.paymentMethod] ?? order.paymentMethod}</h3>
        {transfer ? (
          <>
            {proof ? (
              <a href={proof} target="_blank" rel="noreferrer" className="proof">
                <img src={proof} alt={`صورة تحويل الطلب ${order.number}`} />
              </a>
            ) : (
              <p className="proof-empty"><ImageOff size={18} /> العميلة لسه مرفعتش صورة التحويل</p>
            )}
            <p>
              الحالة: <span className={`badge ${PAYMENT[order.paymentStatus]?.tone ?? ""}`}>{PAYMENT[order.paymentStatus]?.label}</span>
            </p>
            <div className="detail-actions">
              <button className="btn btn-primary" disabled={busy || order.paymentStatus === "PAID"} onClick={() => void decide("PAID")}>
                <Check size={16} /> تمام، اتدفع
              </button>
              <button className="btn btn-secondary" disabled={busy || order.paymentStatus === "FAILED"} onClick={() => void decide("FAILED")}>
                <X size={16} /> مدفعش
              </button>
              <a
                className="btn btn-secondary"
                href={whatsappUrl(order.phone, notPaidText) ?? undefined}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={16} /> ابعتي لها رسالة
              </a>
            </div>
          </>
        ) : (
          <p>هتدفع {money(detail.total)} للمندوب عند الاستلام.</p>
        )}
        {/* Folded by default (owner, 2026-12-10): opened only when she needs the dates. */}
        <details className="detail-history-box">
          <summary>
            اللي حصل في الطلب <small className="table-sub">({detail.history.length.toLocaleString("ar-EG")})</small>
          </summary>
          <ul className="detail-history">
            {detail.history.map((h) => (
              <li key={h.id}>
                <small className="table-sub">
                  {new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" }).format(
                    new Date(h.createdAt),
                  )}
                </small>{" "}
                {h.note ?? h.toStatus}
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
