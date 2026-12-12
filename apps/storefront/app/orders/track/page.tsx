"use client";

import { useState } from "react";
import { PackageSearch } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";
import { ApiError, clientFetch } from "@/lib/api";
import {
  formatDate,
  formatMoney,
  formatNumber,
  statusLabel,
  tidyPhoneInput,
} from "@/lib/display";
import type { TrackedOrder } from "@/lib/types";
import { TransferBox } from "@/components/transfer-box";
import { ShippingPrice } from "@/components/shipping-price";

/**
 * Guest order tracking. Both the order number and the phone must match, so an
 * order number on its own never reveals an address.
 */
export default function TrackOrderPage() {
  const { locale, settings } = useStorefront();
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const ar = locale === "ar";
  const currency = settings.store.currency;

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero">
        <h1>{ar ? "تتبّع طلبك" : "Track your order"}</h1>
        <p>
          {ar
            ? "أدخلي رقم الطلب ورقم الهاتف الذي استخدمتِه في الطلب."
            : "Enter your order number and the phone number used on the order."}
        </p>
      </header>

      <form
        className="panel auth-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          setError(null);
          setOrder(null);
          try {
            const result = await clientFetch<TrackedOrder>("/v1/orders/lookup", {
              method: "POST",
              body: {
                number: String(data.get("number") ?? ""),
                phone: String(data.get("phone") ?? ""),
              },
            });
            setPhone(String(data.get("phone") ?? ""));
            setOrder(result);
          } catch (cause) {
            setError(
              cause instanceof ApiError
                ? cause.message
                : ar
                  ? "تعذّر البحث الآن"
                  : "Lookup is unavailable right now",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="field">
          <label htmlFor="order-number">{ar ? "رقم الطلب" : "Order number"}</label>
          <input
            id="order-number"
            name="number"
            dir="ltr"
            required
            placeholder="MA-20260919-ABC123"
          />
        </div>
        <div className="field">
          <label htmlFor="order-phone">{ar ? "رقم الهاتف" : "Phone number"}</label>
          <input
            id="order-phone"
            name="phone"
            dir="ltr"
            inputMode="tel"
            required
            placeholder="01xxxxxxxxx"
            onInput={tidyPhoneInput}
            pattern="(?:\+20|0020|0)?1[0125][0-9]{8}"
          />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          <PackageSearch size={17} />{" "}
          {busy ? (ar ? "جارٍ البحث…" : "Searching…") : ar ? "عرض الطلب" : "Show order"}
        </button>
      </form>

      {order && (
        <section className="panel order-tracking">
          <header className="order-tracking-head">
            <div>
              <h2 dir="ltr">{order.number}</h2>
              <p>{formatDate(order.placedAt, locale)}</p>
            </div>
            <span className={`status-pill status-${order.status.toLowerCase()}`}>
              {statusLabel(order.status, locale)}
            </span>
          </header>

          <ol className="order-timeline">
            {order.history.map((entry, index) => (
              <li key={`${entry.toStatus}-${index}`} className="is-done">
                <b>{statusLabel(entry.toStatus, locale)}</b>
                <small>{formatDate(entry.createdAt, locale)}</small>
                {entry.note && <p>{entry.note}</p>}
              </li>
            ))}
            {order.upcoming.map((status) => (
              <li key={`next-${status}`} className="is-upcoming">
                <b>{statusLabel(status, locale)}</b>
                <small>{ar ? "الخطوة القادمة المحتملة" : "Possible next step"}</small>
              </li>
            ))}
          </ol>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{ar ? "القطعة" : "Item"}</th>
                  <th>{ar ? "الكمية" : "Qty"}</th>
                  <th>{ar ? "الإجمالي" : "Total"}</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.skuSnapshot}>
                    <td>{item.nameSnapshot}</td>
                    <td>{formatNumber(item.quantity, locale)}</td>
                    <td>{formatMoney(item.lineTotal, locale, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="summary-row">
            <span>{ar ? "المجموع الفرعي" : "Subtotal"}</span>
            <strong>{formatMoney(order.subtotal, locale, currency)}</strong>
          </div>
          {order.discount > 0 && (
            <div className="summary-row discount">
              <span>{ar ? "الخصم" : "Discount"}</span>
              <strong>− {formatMoney(order.discount, locale, currency)}</strong>
            </div>
          )}
          <div className="summary-row shipping-row">
            <span>{ar ? "الشحن" : "Shipping"}</span>
            <ShippingPrice
              charged={order.shipping}
              saved={order.shippingDiscount ?? 0}
              locale={locale}
              currency={currency}
            />
          </div>
          {(order.paymentFee ?? 0) > 0 && (
            <div className="summary-row">
              <span>{ar ? "رسوم الدفع" : "Payment fee"}</span>
              <strong>{formatMoney(order.paymentFee ?? 0, locale, currency)}</strong>
            </div>
          )}
          <div className="summary-row total">
            <span>{ar ? "الإجمالي" : "Total"}</span>
            <strong>{formatMoney(order.total, locale, currency)}</strong>
          </div>
          <p className="field-hint">
            {ar
              ? `التوصيل إلى ${order.governorate} — ${order.area}. ${paymentText(order)}`
              : `Delivery to ${order.governorate} — ${order.area}.`}
          </p>
          {order.transferTo !== undefined && order.transferTo !== null && (
            <TransferBox
              order={{ number: order.number, phone, total: order.total, method: order.paymentMethod, to: order.transferTo }}
              retry
            />
          )}
        </section>
      )}
    </main>
  );
}

/** How she pays, in words: never "cash on delivery" for a transfer. */
function paymentText(order: TrackedOrder) {
  if (order.paymentMethod === "cod") return "الدفع عند الاستلام.";
  const way = order.paymentMethod === "vodafone_cash" ? "فودافون كاش" : "إنستاباي";
  if (order.paymentStatus === "PAID") return `الدفع بـ${way}، واتأكد.`;
  if (order.paymentStatus === "FAILED") return `الدفع بـ${way}: ماقدرناش نأكد التحويل، ارفعي صورة تانية.`;
  return order.hasPaymentProof ? `الدفع بـ${way}: صورة التحويل وصلتنا وبنراجعها.` : `الدفع بـ${way}: مستنيين صورة التحويل.`;
}
