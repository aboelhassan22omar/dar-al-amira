"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { brand } from "@/brand.config";
import { useStorefront } from "./storefront-provider";
import { formatMoney, storeWhatsappNumbers, whatsappLink } from "@/lib/display";
import { ShippingPrice } from "./shipping-price";
import { TransferBox, type TransferOrder } from "./transfer-box";

/**
 * After the order. Cash on delivery: a thank-you. Vodafone Cash or InstaPay: where to send the money,
 * how much, and a place to upload the transfer screenshot, which the owner checks in the admin.
 * The details come from this browser tab; without them (private mode, a reopened link) she is sent to
 * the tracking page, which asks for the phone and shows the same box.
 */
export function CheckoutSuccess({ order }: { order: string | undefined }) {
  const { locale, settings, track } = useStorefront();
  const ar = locale === "ar";
  const whatsappNumber = storeWhatsappNumbers(settings.store)[0];
  // Questions about the order (or an exchange later) go to WhatsApp, with the order number already written.
  const askLink =
    whatsappNumber && order
      ? whatsappLink(
          whatsappNumber,
          ar ? `السلام عليكم، بخصوص طلبي رقم ${order}` : `Hello, about my order ${order}`,
        )
      : null;
  const [last, setLast] = useState<TransferOrder | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("amira-last-order") ?? "null") as TransferOrder | null;
      if (saved && saved.number === order) setLast(saved);
    } catch {
      /* nothing saved: the tracking page link below covers it */
    }
  }, [order]);

  const transfer = last && last.method !== "cod";

  return (
    <main id="content" className="container empty route-enter">
      <div className="empty-icon" style={{ color: "var(--success)" }}>
        <CheckCircle2 size={48} />
      </div>
      <h1 className="section-title">{ar ? brand.thankYou : brand.thankYouEn}</h1>
      <p>
        {ar ? "رقم الطلب" : "Order number"}: <strong dir="ltr">{order ?? "—"}</strong>
      </p>

      {last && last.shipping !== undefined && (
        <div className="success-receipt">
          <div className="summary-row shipping-row">
            <span>{ar ? "الشحن" : "Shipping"}</span>
            <ShippingPrice
              charged={last.shipping}
              saved={last.shippingDiscount ?? 0}
              locale={locale}
              currency={settings.shipping.currency}
            />
          </div>
          <div className="summary-row total">
            <span>{ar ? "الإجمالي" : "Total"}</span>
            <strong>{formatMoney(last.total, locale, settings.shipping.currency)}</strong>
          </div>
        </div>
      )}

      {transfer && last ? (
        <TransferBox order={last} />
      ) : (
        <p>
          {ar
            ? "بارك الله لكِ في اختياركِ، طلبكِ اتسجل بنجاح وهنبدأ تجهيزه بكل عناية."
            : "May it bring you joy. Your order is confirmed and will be prepared with care."}
        </p>
      )}

      <p className="field-hint">
        {ar ? "تقدري تتابعي طلبكِ أو ترفعي صورة التحويل في أي وقت من " : "Follow your order or upload a transfer any time from "}
        <Link className="text-link" href="/orders/track">
          {ar ? "صفحة تتبّع الطلب" : "the tracking page"}
        </Link>
        .
      </p>

      {askLink && (
        <a
          className="btn btn-secondary order-whatsapp"
          href={askLink}
          target="_blank"
          rel="noreferrer"
          onClick={() => track("whatsapp_click", { place: "order_success" })}
        >
          <MessageCircle size={18} aria-hidden="true" />
          {ar ? "اسألي عن طلبك على واتساب" : "Ask about your order on WhatsApp"}
        </a>
      )}

      <Link className="btn btn-secondary" href="/products">
        {ar ? "متابعة التسوق" : "Continue shopping"}
      </Link>
    </main>
  );
}
