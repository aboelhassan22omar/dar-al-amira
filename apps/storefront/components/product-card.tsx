"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { useStorefront } from "./storefront-provider";
import { ProductVisual } from "./product-visual";
import { badgeLabel, colorPhotos, formatMoney, imageForVariant, productName, productSoldOut } from "@/lib/display";
import type { Product } from "@/lib/types";

/**
 * A product in a list (owner, 2026-12-09): the whole card opens the piece. There is no add-to-cart
 * here on purpose: the colour and the option are chosen on the product page, where she sees them.
 * The card shows the front and back of the main colour, and a hint of how many colours there are.
 */
export function ProductCard({ product, eager = false }: { product: Product; eager?: boolean }) {
  const { locale, toggleWishlist, isWished, settings, track } = useStorefront();
  const ar = locale === "ar";
  const name = productName(product, locale);
  const href = `/products/${product.slug}`;
  const mainColorId =
    product.variants.find((variant) => variant.id === product.images[0]?.variantId)?.colorId ?? product.colors[0]?.id ?? null;
  const pair = colorPhotos(product, mainColorId).slice(0, 2);
  const single = imageForVariant(product, product.variants.find((variant) => variant.colorId === mainColorId));
  const wished = isWished(product.id);
  // Every colour sold out: say so before she opens the piece (it outranks an offer badge).
  const soldOut = productSoldOut(product);
  const badge = soldOut ? (ar ? "خلصان" : "Sold out") : badgeLabel(product.badge, locale);
  const fromPrice = product.priceRange?.min ?? product.price;
  const hasRange = (product.priceRange?.max ?? fromPrice) > fromPrice;
  const dots = product.colors.slice(0, 5);
  const more = product.colors.length - dots.length;

  return (
    <article className="product-card">
      <div className={`product-media ${pair.length === 2 ? "is-pair" : ""}`}>
        {badge && <span className={`product-badge ${soldOut ? "is-sold-out" : ""}`}>{badge}</span>}
        <Link href={href} onClick={() => track("product_card_click", { productId: product.id })} aria-label={name}>
          {pair.length === 2 ? (
            pair.map((image, index) => (
              <ProductVisual key={image.url} src={image.url} alt={index === 0 ? name : ""} loading={eager ? "eager" : "lazy"} />
            ))
          ) : (
            <ProductVisual src={single.url} alt={name} tintable={single.tintable} loading={eager ? "eager" : "lazy"} />
          )}
        </Link>
      </div>
      {/* The heart sits beside the name, not on the photo, where the arch top hid it (owner, 2026-12-18). */}
      <div className="product-foot">
      <Link href={href} className="product-info" tabIndex={-1}>
        <h3 className="product-name">{name}</h3>
        <div className="price">
          <span>
            {hasRange && (ar ? "من " : "From ")}
            {formatMoney(fromPrice, locale, settings.store.currency)}
          </span>
          {product.compareAtPrice && product.compareAtPrice > product.price && (
            <del>{formatMoney(product.compareAtPrice, locale, settings.store.currency)}</del>
          )}
        </div>
        {product.colors.length > 1 && (
          <span className="color-hint">
            <span className="color-hint-dots" aria-hidden="true">
              {dots.map((color) => (
                <i key={color.id} style={{ background: color.hex }} />
              ))}
            </span>
            {ar ? `${product.colors.length} لون` : `${product.colors.length} colours`}
            {more > 0 && <span className="sr-only">{ar ? "اختاري اللون من صفحة القطعة" : "Choose on the product page"}</span>}
          </span>
        )}
      </Link>
      <button
        className="icon-btn heart"
        aria-label={ar ? `${wished ? "إزالة" : "إضافة"} ${name} ${wished ? "من" : "إلى"} المفضلة` : `${wished ? "Remove" : "Save"} ${name}`}
        aria-pressed={wished}
        onClick={() => toggleWishlist(product.id, name)}
      >
        <Heart size={18} fill={wished ? "currentColor" : "none"} />
      </button>
      </div>
    </article>
  );
}
