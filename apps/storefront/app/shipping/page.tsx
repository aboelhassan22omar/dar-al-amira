"use client";

import Link from "next/link";
import { PackageCheck, RefreshCcw, Truck } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";
import { formatMoney, formatNumber } from "@/lib/display";

export default function ShippingPage() {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const shipping = settings.shipping;
  const currency = shipping.currency;

  const cards = ar
    ? [
        [
          "التوصيل",
          "تظهر التكلفة والمدة بوضوح عند اختيار المحافظة. لا توجد رسوم مخفية.",
        ],
        ["تأكيد الطلب", "بنأكد معاكِ التفاصيل على واتساب قبل تجهيز وشحن الطلب."],
        [
          "الاستبدال والأسئلة",
          "لو حابة تستبدلي قطعة أو عندك أي سؤال، ابعتيلنا على واتساب ونتفق سوا على كل التفاصيل.",
        ],
      ]
    : [
        [
          "Delivery",
          "Cost and timing appear clearly after choosing your governorate. No hidden fees.",
        ],
        [
          "Order confirmation",
          "We confirm the details with you on WhatsApp before preparing and shipping the order.",
        ],
        [
          "Exchanges & questions",
          "To exchange a piece or ask anything, message us on WhatsApp and we will arrange the details together.",
        ],
      ];
  const icons = [Truck, PackageCheck, RefreshCcw];

  return (
    <main id="content" className="container route-enter">
      <header className="page-hero">
        <h1>{ar ? "الشحن والاستبدال" : "Shipping & exchanges"}</h1>
        {shipping.freeThreshold > 0 && (
          <p>
            {ar
              ? `الشحن مجاني للطلبات من ${formatMoney(shipping.freeThreshold, locale, currency)}.`
              : `Free shipping on orders from ${formatMoney(shipping.freeThreshold, locale, currency)}.`}
          </p>
        )}
      </header>

      <section className="benefits info-grid">
        {cards.map(([title, text], index) => {
          const Icon = icons[index]!;
          return (
            <article className="benefit" key={title}>
              <Icon />
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          );
        })}
      </section>

      {/* The same zones the checkout quotes from, so the table can never disagree
          with what a shopper is charged. */}
      {shipping.zones.length > 0 && (
        <section className="panel">
          <h2>{ar ? "تكلفة ومدة الشحن حسب المنطقة" : "Cost and time by region"}</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{ar ? "المنطقة" : "Region"}</th>
                  <th>{ar ? "المحافظات" : "Governorates"}</th>
                  <th>{ar ? "التكلفة" : "Cost"}</th>
                  <th>{ar ? "المدة" : "Time"}</th>
                </tr>
              </thead>
              <tbody>
                {shipping.zones.map((zone) => (
                  <tr key={zone.id}>
                    <td>{zone.name}</td>
                    <td>{zone.governorates.join("، ")}</td>
                    <td>{formatMoney(zone.rate, locale, currency)}</td>
                    <td>
                      {ar
                        ? `${formatNumber(zone.minDays, locale)}–${formatNumber(zone.maxDays, locale)} أيام عمل`
                        : `${zone.minDays}–${zone.maxDays} working days`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-hint">
            {ar
              ? `المناطق غير المدرجة تُشحن بالسعر الافتراضي ${formatMoney(shipping.defaultRate, locale, currency)}.`
              : `Regions not listed ship at the default rate of ${formatMoney(shipping.defaultRate, locale, currency)}.`}
          </p>
        </section>
      )}

      <section className="panel">
        <h2>{ar ? "تتبّع طلبك" : "Track your order"}</h2>
        <p>
          {ar
            ? "أدخلي رقم الطلب ورقم هاتفك لرؤية حالة الطلب وخطواته."
            : "Enter your order number and phone to see its status and steps."}
        </p>
        <Link className="btn btn-secondary" href="/orders/track">
          {ar ? "صفحة التتبّع" : "Tracking page"}
        </Link>
      </section>
    </main>
  );
}
