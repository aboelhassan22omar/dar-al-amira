"use client";

import { formatMoney, formatNumber, type Locale } from "@/lib/display";

/** The label next to a reduced shipping price: free, a tier's percent, or the flat offer. */
export function shippingOfferLabel(charged: number, saved: number, locale: Locale, tierPercent?: number | null) {
  const ar = locale === "ar";
  if (charged === 0) return ar ? "شحن مجاني" : "Free shipping";
  // The checkout knows the tier; a stored order only has the amounts: the flat offer (10 EGP) is a small
  // share of any zone price, an order-value tier is half or more.
  // (a tier price is rounded down to a whole pound, so 75 -> 37 reads as 51%: snap to the nearest 5)
  const percent = tierPercent ?? Math.round((saved / (charged + saved)) * 20) * 5;
  if (tierPercent != null || percent >= 50)
    return ar ? `خصم ${formatNumber(percent, locale)}٪ على الشحن` : `${percent}% off shipping`;
  return ar ? "عرض على الشحن" : "Shipping offer";
}

/**
 * The shipping price once she has chosen her governorate (owner, 2026-12-13): the zone price struck
 * through, the price she pays next to it and a small label («عرض على الشحن», «خصم ٥٠٪ على الشحن»,
 * «شحن مجاني»). Only the checkout, the order page and the order confirmation show it; nothing before
 * the checkout shows a shipping amount.
 *
 * `charged` is what she pays (it is in the total), `saved` what the offer took off. `animateKey`
 * replays the entrance when the price changes, so the new price is noticed.
 */
export function ShippingPrice({
  charged,
  saved,
  locale,
  currency,
  animateKey,
  tierPercent,
}: {
  charged: number;
  saved: number;
  locale: Locale;
  currency: string;
  animateKey?: string | number;
  /** The order-value tier that set the price, when known (the checkout's quote). */
  tierPercent?: number | null;
}) {
  const ar = locale === "ar";
  const free = charged === 0;
  const chargedLabel = free ? (ar ? "مجاني" : "Free") : formatMoney(charged, locale, currency);
  if (saved <= 0) return <span>{chargedLabel}</span>;
  const original = formatMoney(charged + saved, locale, currency);
  return (
    <span className="ship-price" key={animateKey} data-free={free || undefined}>
      <span className="ship-offer">{shippingOfferLabel(charged, saved, locale, tierPercent)}</span>
      <del className="ship-was" aria-label={ar ? `بدل ${original}` : `was ${original}`}>
        {original}
      </del>
      <strong className="ship-now">{chargedLabel}</strong>
    </span>
  );
}
