"use client";

import Link from "next/link";
import { PackageCheck, RefreshCcw, Truck } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";

export default function ShippingPage() {
  const { locale, settings } = useStorefront();
  const ar = locale === "ar";
  const shipping = settings.shipping;

  const cards = ar
    ? [
        [
          "التوصيل",
          "تكلفة الشحن بتظهر بوضوح في صفحة إتمام الطلب أول ما تختاري المحافظة. مفيش رسوم مخفية.",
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
          "The shipping cost appears clearly after choosing your governorate. No hidden fees.",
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

      {/* Where she can order from (no delivery days and no tracking: owner, 2026-12-18), from the same zones the checkout quotes. No
          amounts here (owner, 2026-12-13): the price, with the shipping offer, shows at checkout once she
          picks her governorate. */}
      {shipping.zones.length > 0 && (
        <section className="panel">
          <h2>{ar ? "المحافظات اللي بنوصّلها" : "Where we deliver"}</h2>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

    </main>
  );
}
