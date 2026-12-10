"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useStorefront } from "./storefront-provider";
import { TransferBox, type TransferOrder } from "./transfer-box";

/**
 * After the order. Cash on delivery: a thank-you. Vodafone Cash or InstaPay: where to send the money,
 * how much, and a place to upload the transfer screenshot, which the owner checks in the admin.
 * The details come from this browser tab; without them (private mode, a reopened link) she is sent to
 * the tracking page, which asks for the phone and shows the same box.
 */
export function CheckoutSuccess({ order }: { order: string | undefined }) {
  const { locale } = useStorefront();
  const ar = locale === "ar";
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
      <h1 className="section-title">{ar ? "شكرًا لاختياركِ دار الأميرة" : "Thank you for choosing Dar Al-Amira"}</h1>
      <p>
        {ar ? "رقم الطلب" : "Order number"}: <strong dir="ltr">{order ?? "—"}</strong>
      </p>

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

      <Link className="btn btn-secondary" href="/products">
        {ar ? "متابعة التسوق" : "Continue shopping"}
      </Link>
    </main>
  );
}
