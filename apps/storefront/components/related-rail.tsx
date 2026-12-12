"use client";

import { useReveal } from "@/lib/reveal";
import Link from "next/link";
import { useStorefront } from "./storefront-provider";
import { colorPhotos, formatMoney, imageForVariant, productName } from "@/lib/display";
import type { Product } from "@/lib/types";

/**
 * "قد يعجبكِ أيضًا": a light rail of other pieces, smaller than the shop cards so it reads as a
 * suggestion, not a second catalogue. It swipes on a phone and shows the piece's front photo.
 */
export function RelatedRail({ products }: { products: Product[] }) {
  const { locale, settings, track } = useStorefront();
  const revealGroup = useReveal<HTMLElement>(true);
  const ar = locale === "ar";
  if (!products.length) return null;
  return (
    <section className="section related" aria-labelledby="related-title">
      <h2 id="related-title" className="section-title">
        {ar ? "قد يعجبكِ أيضًا" : "You may also like"}
      </h2>
      <ul className="related-rail" ref={revealGroup}>
        {products.map((product) => {
          const mainColorId =
            product.variants.find((variant) => variant.id === product.images[0]?.variantId)?.colorId ?? product.colors[0]?.id ?? null;
          const photo = colorPhotos(product, mainColorId)[0] ?? imageForVariant(product, undefined);
          const name = productName(product, locale);
          return (
            <li key={product.id}>
              <Link
                href={`/products/${product.slug}`}
                className="related-item"
                onClick={() => track("related_click", { productId: product.id })}
              >
                <span className="related-photo">
                  <img src={photo.url} alt={name} loading="lazy" />
                </span>
                <b>{name}</b>
                <small>
                  {formatMoney(product.priceRange?.min ?? product.price, locale, settings.store.currency)}
                  {product.colors.length > 1 ? ` · ${ar ? `${product.colors.length} لون` : `${product.colors.length} colours`}` : ""}
                </small>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
