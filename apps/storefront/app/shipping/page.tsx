"use client";

import Link from "next/link";
import { PackageCheck, RefreshCcw, Truck } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";
import { formatNumber } from "@/lib/display";

export default function ShippingPage() {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const shipping = settings.shipping;

  const cards = ar
    ? [
        [
          "التوصيل",
          "تكلفة الشحن ومدته بتظهر بوضوح في صفحة إتمام الطلب أول ما تختاري المحافظة. مفيش رسوم مخفية.",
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
        <p>{ar ? "الشحن لكل محافظات مصر." : "Shipping to every governorate in Egypt."}</p>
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

      {/* Where she can order from and how long it takes, from the same zones the checkout quotes. No
          amounts here (owner, 2026-12-13): the price, with the shipping offer, shows at checkout once she
          picks her governorate. */}
      {shipping.zones.length > 0 && (
        <section className="panel">
          <h2>{ar ? "مدة التوصيل حسب المنطقة" : "Delivery time by region"}</h2>
          <p>
            {ar
              ? "الشحن لكل المحافظات. تكلفة الشحن بتظهرلكِ في صفحة إتمام الطلب أول ما تختاري محافظتكِ."
              : "We ship to every governorate. The shipping cost shows at checkout as soon as you choose your governorate."}
          </p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{ar ? "المنطقة" : "Region"}</th>
                  <th>{ar ? "المحافظات والمدن" : "Governorates & cities"}</th>
                  <th>{ar ? "المدة" : "Time"}</th>
                </tr>
              </thead>
              <tbody>
                {shipping.zones.map((zone) => (
                  <tr key={zone.id}>
                    <td>{zone.name}</td>
                    <td>
                      {zone.areas?.length
                        ? `${zone.areas.join("، ")} (${zone.governorates.join("، ")})`
                        : zone.governorates.join("، ")}
                    </td>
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
