"use client";

import { useState } from "react";
import { useStorefront } from "./storefront-provider";
import type { Locale } from "@/lib/display";

/** Whole pounds without a thousands separator, as the owner writes them («بـ١٠٠٠ جنيه»). */
const pounds = (piastres: number, locale: Locale) =>
  new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", { useGrouping: false }).format(Math.round(piastres / 100));

/**
 * The always-visible offer strip at the very top (owner, 2026-12-13): the order-value shipping tiers,
 * one after the other, in a seamless marquee. The lines come from the same settings the checkout prices
 * with, so the strip can never promise another threshold. Pauses on hover and while held; with reduced
 * motion the lines fade in turn instead of moving.
 */
export function OfferBar() {
  const { locale, settings } = useStorefront();
  const [held, setHeld] = useState(false);
  const ar = locale === "ar";
  const tiers = [...(settings.shipping.tiers ?? [])].sort((a, b) => a.minSubtotal - b.minSubtotal);
  if (!tiers.length) return null;

  const lines = tiers.map((tier) => {
    const amount = pounds(tier.minSubtotal, locale);
    const percent = new Intl.NumberFormat(ar ? "ar-EG" : "en-EG").format(tier.percent);
    if (tier.percent >= 100)
      return ar
        ? `🎁 اطلبي بـ${amount} جنيه أو أكتر والشحن عليكي مجاني ${percent}٪`
        : `🎁 Order ${amount} EGP or more and shipping is 100% free`;
    return ar
      ? `🚚 اطلبي بـ${amount} جنيه أو أكتر وخدي خصم ${percent}٪ على الشحن`
      : `🚚 Order ${amount} EGP or more and get ${tier.percent}% off shipping`;
  });
  // One half of the loop: the lines repeated so a half is wider than any screen; the second half is a copy.
  const half = [...lines, ...lines, ...lines];

  return (
    <aside
      className="offer-bar"
      aria-label={ar ? "عروض الشحن" : "Shipping offers"}
      data-held={held || undefined}
      onPointerDown={() => setHeld(true)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onPointerLeave={() => setHeld(false)}
    >
      <ul className="sr-only">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="offer-track" aria-hidden="true">
        {[0, 1].map((copy) => (
          <div className="offer-run" key={copy}>
            {half.map((line, index) => (
              <span className="offer-item" key={`${copy}-${index}`}>
                {line}
              </span>
            ))}
          </div>
        ))}
      </div>
      {/* Reduced motion: the lines take turns in place. */}
      <div className="offer-static" aria-hidden="true" style={{ "--offer-count": lines.length } as React.CSSProperties}>
        {lines.map((line, index) => (
          <span key={line} style={{ "--offer-index": index } as React.CSSProperties}>
            {line}
          </span>
        ))}
      </div>
    </aside>
  );
}
