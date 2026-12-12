"use client";

import { Check, Heart, MessageCircle, Minus, Plus, ShoppingBag, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flyToBag } from "@/lib/motion";
import { useCart } from "./cart-context";
import { useStorefront } from "./storefront-provider";
import {
  colorName,
  colorSoldOut,
  formatMoney,
  pick,
  productName,
  sizesForColor,
  storeWhatsappNumbers,
  whatsappLink,
} from "@/lib/display";
import { siteUrl } from "@/lib/api";
import type { Product, Variant } from "@/lib/types";

export function ProductDetails({
  product,
  colorId,
  size,
  onColorChange,
  onSizeChange,
  variant,
  rating,
}: {
  product: Product;
  colorId: string | null;
  size: string | null;
  onColorChange: (colorId: string) => void;
  onSizeChange: (size: string) => void;
  variant: Variant | undefined;
  rating: { average: number; count: number };
}) {
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  // "Added": the button turns gold with a tick for a moment, then goes back to "add".
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(addedTimer.current), []);
  const { add } = useCart();
  const { locale, toggleWishlist, isWished, showNotice, settings, track } =
    useStorefront();

  const ar = locale === "ar";
  const name = productName(product, locale);
  const color = product.colors.find((entry) => entry.id === colorId);
  const sizes = sizesForColor(product, colorId);
  const currency = settings.store.currency;
  const price = variant?.price ?? product.price;
  const maxQuantity = 20;
  // Sold out: the owner's switch in the admin. The colour stays selectable so she can see it.
  const soldOut = Boolean(variant && !variant.available);
  const unavailable = !variant || soldOut;
  const soldOutLabel = ar ? "خلصان" : "Sold out";
  const freeThreshold = settings.shipping.freeThreshold;
  const remainingForFree = Math.max(0, freeThreshold - price * quantity);
  // «اسألي على واتساب»: the message names the piece (and the colour she is looking at) with its link.
  const askNumber = storeWhatsappNumbers(settings.store)[0];
  const askLink = askNumber
    ? whatsappLink(
        askNumber,
        [
          ar ? `السلام عليكم، عايزة أسأل عن: ${product.nameAr}` : `Hello, I have a question about: ${name}`,
          [color ? colorName(color, locale) : "", variant?.size ?? ""].filter(Boolean).join(" - "),
          `${siteUrl()}/products/${product.slug}`,
        ]
          .filter(Boolean)
          .join("\n"),
      )
    : null;

  async function addToCart(button: HTMLElement) {
    if (!variant) return;
    setBusy(true);
    const result = await add(variant.id, quantity);
    setBusy(false);
    if (result.ok) {
      flyToBag(button, color?.hex);
      setJustAdded(true);
      window.clearTimeout(addedTimer.current);
      addedTimer.current = window.setTimeout(() => setJustAdded(false), 1800);
      track("add_to_cart", { productId: product.id, variantId: variant.id, quantity, price });
      showNotice(ar ? `تمت إضافة ${name} إلى السلة` : `${name} added to cart`);
    } else
      // The server's own reason when it has one (a colour that just sold out, for example).
      showNotice(result.message || (ar ? "ماتضافتش، جرّبي تاني" : "Could not add right now — please retry"));
  }

  return (
    <div className="pdp-details">
      {/* Phone: the price and the button stay under the thumb while she scrolls the photos and colours. */}
      <div className="buy-bar" role="region" aria-label={ar ? "الشراء" : "Buy"}>
        <span className="buy-bar-info">
          {color && <i style={{ background: color.hex }} aria-hidden="true" />}
          <span>
            <b>{formatMoney(price, locale, currency)}</b>
            <small>
              {color ? colorName(color, locale) : ""}
              {variant?.size ? ` · ${variant.size}` : ""}
            </small>
          </span>
        </span>
        <button
          className={`btn btn-primary add-btn ${justAdded ? "is-added" : ""} ${busy ? "is-busy" : ""}`}
          disabled={unavailable || busy}
          onClick={(event) => void addToCart(event.currentTarget)}
        >
          <span className="add-btn-face" key={justAdded ? "added" : "add"}>
            {justAdded ? <Check size={19} strokeWidth={2.4} /> : <ShoppingBag size={18} />}
            {soldOut
              ? soldOutLabel
              : unavailable
                ? ar ? "غير متاح" : "Unavailable"
                : busy
                  ? ar ? "بتتضاف…" : "Adding"
                  : justAdded
                    ? ar ? "اتضافت للسلة" : "In your bag"
                    : ar ? "أضيفي للسلة" : "Add to bag"}
          </span>
        </button>
      </div>
      <span className="eyebrow">
        <Link href={`/products?category=${product.category.slug}`}>
          {pick(locale, product.category.nameAr, product.category.nameEn)}
        </Link>
      </span>
      <h1>{name}</h1>

      {rating.count > 0 && (
        <p className="pdp-rating">
          <span aria-hidden="true">
            {"★".repeat(Math.round(rating.average))}
            {"☆".repeat(5 - Math.round(rating.average))}
          </span>{" "}
          <span>
            {ar
              ? `${rating.average} من ٥ — ${rating.count} مراجعة`
              : `${rating.average} of 5 — ${rating.count} reviews`}
          </span>
        </p>
      )}

      <div className="price pdp-price">
        <span>{formatMoney(price, locale, currency)}</span>
        {product.compareAtPrice && product.compareAtPrice > product.price && (
          <>
            <del>{formatMoney(product.compareAtPrice, locale, currency)}</del>
            <span className="save-pill">
              {ar
                ? `وفّري ${product.discountPercent}٪`
                : `Save ${product.discountPercent}%`}
            </span>
          </>
        )}
      </div>

      <p>{pick(locale, product.description, product.descriptionEn)}</p>

      {product.colors.length > 0 && (
        <>
          <span className="label">
            {ar ? "اللون" : "Color"}
            {color ? `: ${colorName(color, locale)}` : ""}
            {color && colorSoldOut(product, color.id) ? ` (${soldOutLabel})` : ""}
          </span>
          <div className="color-options">
            {product.colors.map((entry) => {
              const out = colorSoldOut(product, entry.id);
              return (
                <button
                  key={entry.id}
                  className={`color-option ${out ? "is-sold-out" : ""}`}
                  style={{ "--color": entry.hex } as React.CSSProperties}
                  aria-label={`${ar ? "اختيار لون" : "Choose color"} ${colorName(entry, locale)}${out ? ` — ${soldOutLabel}` : ""}`}
                  aria-pressed={colorId === entry.id}
                  onClick={() => onColorChange(entry.id)}
                >
                  <span />
                </button>
              );
            })}
          </div>
        </>
      )}

      {sizes.length > 0 && (
        <>
          <span className="label">
            {/* The option is a size for most pieces, and "with or without niqab" for some khimars. */}
            {sizes.some((entry) => entry.includes("نقاب")) ? (ar ? "النقاب" : "Niqab") : ar ? "القياس" : "Size"}
            {size ? `: ${size}` : ""}
          </span>
          <div className="options size-options">
            {sizes.map((entry) => {
              const sizeVariant = product.variants.find(
                (candidate) =>
                  candidate.size === entry &&
                  (colorId === null || candidate.colorId === colorId),
              );
              const missing = !sizeVariant;
              const out = Boolean(sizeVariant && !sizeVariant.available);
              return (
                <button
                  key={entry}
                  className={`option ${size === entry ? "selected" : ""} ${missing || out ? "is-unavailable" : ""}`}
                  aria-pressed={size === entry}
                  onClick={() => onSizeChange(entry)}
                >
                  {entry}
                  {(missing || out) && (
                    <small>{out ? ` — ${soldOutLabel}` : ar ? " — غير متاح" : " — unavailable"}</small>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {variant && (
        <p className="sku">
          {ar ? "كود القطعة" : "Item code"}: {variant.sku}
        </p>
      )}

      <div className="add-row">
        <div className="quantity">
          <button
            aria-label={ar ? "تقليل الكمية" : "Decrease quantity"}
            disabled={quantity <= 1}
            onClick={() => setQuantity(Math.max(1, quantity - 1))}
          >
            <Minus size={16} />
          </button>
          <output aria-live="polite">{quantity}</output>
          <button
            aria-label={ar ? "زيادة الكمية" : "Increase quantity"}
            disabled={quantity >= maxQuantity}
            onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))}
          >
            <Plus size={16} />
          </button>
        </div>
        <button
          className={`btn btn-primary add-btn ${justAdded ? "is-added" : ""} ${busy ? "is-busy" : ""}`}
          disabled={unavailable || busy}
          onClick={(event) => void addToCart(event.currentTarget)}
        >
          <span className="add-btn-face" key={justAdded ? "added" : "add"}>
            {justAdded ? <Check size={19} strokeWidth={2.4} /> : <ShoppingBag size={19} />}
            {soldOut
              ? soldOutLabel
              : unavailable
                ? ar ? "غير متاح" : "Unavailable"
                : busy
                  ? ar ? "جارٍ الإضافة" : "Adding"
                  : justAdded
                    ? ar ? "اتضافت للسلة" : "In your bag"
                    : ar ? "أضيفي إلى السلة" : "Add to cart"}
          </span>
        </button>
      </div>

      {freeThreshold > 0 && (
        <p className="shipping-hint">
          <Truck size={16} />{" "}
          {remainingForFree === 0
            ? ar
              ? "هذه القطعة تؤهلك للشحن المجاني"
              : "This piece qualifies for free shipping"
            : ar
              ? `أضيفي ${formatMoney(remainingForFree, locale, currency)} للشحن المجاني`
              : `Add ${formatMoney(remainingForFree, locale, currency)} for free shipping`}
        </p>
      )}

      <button
        className="btn btn-secondary wish-btn"
        style={{ width: "100%", marginTop: 4 }}
        aria-pressed={isWished(product.id)}
        onClick={() => toggleWishlist(product.id, name)}
      >
        <Heart
          size={18}
          fill={isWished(product.id) ? "currentColor" : "none"}
        />{" "}
        {ar
          ? isWished(product.id)
            ? "محفوظ في المفضلة"
            : "احفظي في المفضلة"
          : isWished(product.id)
            ? "Saved to wishlist"
            : "Save to wishlist"}
      </button>

      {askLink && (
        <a
          className="ask-whatsapp"
          href={askLink}
          target="_blank"
          rel="noreferrer"
          onClick={() => track("whatsapp_click", { place: "product", productId: product.id })}
        >
          <MessageCircle size={18} aria-hidden="true" />
          {ar ? "اسألي على واتساب" : "Ask on WhatsApp"}
        </a>
      )}

      <div className="accordion">
        <details open>
          <summary>{ar ? "الخامة والتفاصيل" : "Fabric & details"}</summary>
          <ul className="spec-list">
            {product.material && (
              <li>
                <span>{ar ? "الخامة" : "Material"}</span>
                <span>{product.material}</span>
              </li>
            )}
            {product.fabric && (
              <li>
                <span>{ar ? "النسيج" : "Fabric"}</span>
                <span>{product.fabric}</span>
              </li>
            )}
            <li>
              <span>{ar ? "القسم" : "Category"}</span>
              <span>
                {pick(locale, product.category.nameAr, product.category.nameEn)}
              </span>
            </li>
            {!product.material && !product.fabric && (
              <li>
                <span>
                  {ar
                    ? "لم تُضف تفاصيل الخامة لهذه القطعة بعد."
                    : "Fabric details have not been added for this piece yet."}
                </span>
              </li>
            )}
          </ul>
        </details>
        {product.careInstructions && (
          <details>
            <summary>{ar ? "العناية بالقطعة" : "Care guide"}</summary>
            <p>{product.careInstructions}</p>
          </details>
        )}
        <details>
          <summary>{ar ? "الشحن والاستبدال" : "Shipping & exchanges"}</summary>
          <p>
            {ar
              ? "تُحسب تكلفة الشحن ومدته حسب المحافظة قبل تأكيد الطلب، وتختاري طريقة الدفع في صفحة الطلب. الاستبدال وأي سؤال بنتفق عليه على واتساب."
              : "Shipping cost and timing are calculated by governorate before you confirm; you choose how to pay at checkout. Exchanges and questions are arranged on WhatsApp."}
          </p>
          <Link className="text-link" href="/shipping">
            {ar ? "تفاصيل الشحن" : "Shipping details"}
          </Link>
        </details>
      </div>
    </div>
  );
}
