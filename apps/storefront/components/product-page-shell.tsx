"use client";

import Link from "next/link";
import { islamicContent } from "@amira/content";
import { ProductReviews } from "./product-reviews";
import { RelatedRail } from "./related-rail";
import { useEffect, useMemo, useState } from "react";
import { ProductDetails } from "./product-details";
import { PairGallery } from "./pair-gallery";
import { ProductVisual } from "./product-visual";
import { useStorefront } from "./storefront-provider";
import { colorPhotos,
  colorName,
  colorSoldOut,
  formatDate,
  imageForVariant,
  productName,
  sizesForColor,
  variantFor,
} from "@/lib/display";
import type { ProductPayload } from "@/lib/types";

/** The first option of a colour that can still be bought, else its first option. */
const firstOpenSize = (product: ProductPayload["product"], colorId: string | null) => {
  const options = sizesForColor(product, colorId);
  return options.find((entry) => variantFor(product, colorId, entry)?.available) ?? options[0];
};

const jameel = islamicContent.find((item) => item.id === "allah-jameel");

export function ProductPageShell({
  product,
  related,
  reviews,
  rating,
}: ProductPayload) {
  const { locale, track } = useStorefront();
  // Open on the colour of the main photo, so the picture and the chosen colour agree, unless that
  // colour is sold out: then on the first colour she can still buy.
  const photoColorId =
    product.variants.find((variant) => variant.id === product.images[0]?.variantId)?.colorId ??
    product.colors[0]?.id ??
    null;
  const initialColorId = colorSoldOut(product, photoColorId)
    ? (product.colors.find((entry) => !colorSoldOut(product, entry.id))?.id ?? photoColorId)
    : photoColorId;
  const [colorId, setColorId] = useState<string | null>(initialColorId);
  // The first option this colour really has and can still be bought (an option the owner switched
  // off for it is skipped, a sold-out one only when another option is left).
  const [size, setSize] = useState<string | null>(
    firstOpenSize(product, initialColorId) ?? product.sizes[0] ?? null,
  );
  const [active, setActive] = useState(0);

  const ar = locale === "ar";
  const name = productName(product, locale);
  const color = product.colors.find((entry) => entry.id === colorId);
  const variant = useMemo(
    () => variantFor(product, colorId, size),
    [colorId, product, size],
  );

  useEffect(() => {
    track("product_view", { productId: product.id, slug: product.slug });
  }, [product.id, product.slug, track]);

  // A colour with its own photography shows that photo; otherwise the neutral
  // studio image is tinted, and the remaining catalogue images follow it.
  const gallery = useMemo(() => {
    const selected = imageForVariant(product, variant);
    // A product photographed in every colour shows only the chosen colour's photos (front, back...).
    const colorOf = (variantId: string | null) => product.variants.find((entry) => entry.id === variantId)?.colorId;
    const ofColor = product.images.filter((image) => colorId && colorOf(image.variantId) === colorId);
    const rest = (ofColor.length ? ofColor : product.images)
      .filter((image) => image.url !== selected.url)
      .map((image) => ({
        url: image.url,
        alt: image.alt,
        tintable: image.neutral,
      }));
    return [selected, ...rest];
  }, [colorId, product, variant]);

  // A new colour brings its photo to the front.
  useEffect(() => setActive(0), [colorId]);

  const current = gallery[Math.min(active, gallery.length - 1)] ?? gallery[0];
  // Front and back side by side (and any further photos of the colour under them).
  const pair = colorPhotos(product, colorId);

  return (
    <main id="content" className="route-enter">
      <div className="container">
        <nav
          className="breadcrumbs"
          style={{ paddingTop: 24 }}
          aria-label={ar ? "مسار التنقل" : "Breadcrumb"}
        >
          <Link href="/">{ar ? "الرئيسية" : "Home"}</Link>
          {" / "}
          <Link href={`/products?category=${product.category.slug}`}>
            {ar
              ? product.category.nameAr
              : (product.category.nameEn ?? product.category.nameAr)}
          </Link>
          {" / "}
          <span aria-current="page">{name}</span>
        </nav>

        <div className="pdp">
          {pair.length >= 2 ? (
            <PairGallery
              label={ar ? "صور المنتج من قدام ومن الضهر" : "Front and back"}
              dotLabel={(index) => (ar ? `الصورة ${index + 1}` : `Photo ${index + 1}`)}
            >
              {pair.map((image, index) => (
                <figure key={index} className="pair-shot">
                  <ProductVisual
                    src={image.url}
                    alt={`${image.alt}${color ? ` — ${colorName(color, locale)}` : ""}`}
                    loading="eager"
                  />
                  <figcaption>{index === 0 ? (ar ? "من قدام" : "Front") : index === 1 ? (ar ? "من الضهر" : "Back") : ""}</figcaption>
                </figure>
              ))}
            </PairGallery>
          ) : (
          <div className="gallery">
            {current && (
              <ProductVisual
                src={current.url}
                alt={`${current.alt}${color ? ` — ${colorName(color, locale)}` : ""}`}
                color={color?.hex}
                tintable={current.tintable}
                loading="eager"
              />
            )}
            {gallery.length > 1 && (
              <div
                className="gallery-thumbs"
                role="tablist"
                aria-label={ar ? "صور المنتج" : "Product images"}
              >
                {gallery.map((image, index) => (
                  <button
                    key={`${image.url}-${index}`}
                    role="tab"
                    aria-selected={index === active}
                    aria-label={`${ar ? "صورة" : "Image"} ${index + 1}`}
                    className={`gallery-thumb ${index === active ? "active" : ""}`}
                    onClick={() => setActive(index)}
                  >
                    <ProductVisual
                      src={image.url}
                      alt=""
                      color={color?.hex}
                      tintable={image.tintable}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
          )}
          <ProductDetails
            product={product}
            colorId={colorId}
            size={size}
            variant={variant}
            rating={rating}
            onColorChange={(next) => {
              setColorId(next);
              setActive(0);
              // Keep the option if this colour has it and it is not sold out; otherwise move to one it has.
              const options = sizesForColor(product, next);
              const keep = size !== null && options.includes(size) && variantFor(product, next, size)?.available;
              if (size !== null && options.length && !keep) setSize(firstOpenSize(product, next) ?? null);
            }}
            onSizeChange={setSize}
          />
        </div>

        {/* A quiet line of the Sunnah between the piece and what follows (owner, 2026-12-18): apart
            from the price, the buttons and the photos. */}
        {jameel && (
          <p className="hadith-band" dir="rtl" lang="ar">
            <span className="glass-pill">
              قال رسول الله ﷺ: «{jameel.arabic}»<small>رواه مسلم</small>
            </span>
          </p>
        )}
        <ProductReviews slug={product.slug} reviews={reviews} rating={rating} />
        <RelatedRail products={related} />
      </div>
    </main>
  );
}
