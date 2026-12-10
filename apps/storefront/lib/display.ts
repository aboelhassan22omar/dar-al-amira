import type { BadgeKey, Color, Product, Variant } from "./types";

export type Locale = "ar" | "en";

/**
 * Prices are stored as piastres and formatted with the shopper's locale, so the
 * storefront never does floating-point arithmetic on money.
 */
export const formatMoney = (
  piastres: number,
  locale: Locale = "ar",
  currency = "EGP",
) =>
  new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(piastres / 100);

export const formatNumber = (value: number, locale: Locale = "ar") =>
  new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG").format(value);

export const formatDate = (iso: string, locale: Locale = "ar") =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    // Cairo time on the server and in the browser alike, so both render the same day.
    timeZone: "Africa/Cairo",
  }).format(new Date(iso));

/** Falls back to Arabic when a translation has not been filled in yet. */
export const pick = (
  locale: Locale,
  arabic: string,
  english?: string | null,
) => (locale === "en" && english ? english : arabic);

export const productName = (product: Product, locale: Locale) =>
  pick(locale, product.nameAr, product.nameEn);

export const colorName = (color: Color, locale: Locale) =>
  pick(locale, color.nameAr, color.nameEn);

// No "وصل حديثًا" badge (owner, 2026-12-09) and no "مختار" badge (owner, 2026-12-10): those products show no badge.
const badgeText: Partial<Record<Exclude<BadgeKey, null>, { ar: string; en: string }>> = {
  bestseller: { ar: "الأكثر طلبًا", en: "Bestseller" },
  sale: { ar: "عرض خاص", en: "Special offer" },
};

export const badgeLabel = (badge: BadgeKey, locale: Locale) =>
  (badge && badgeText[badge]?.[locale]) || null;

/**
 * A card or product page shows one image per selected colour when the catalogue
 * has one; otherwise it tints the neutral placeholder photo. `tintable` is a
 * property of the image, not a guess based on the file name.
 */
export function imageForVariant(
  product: Product,
  variant: Variant | undefined,
): { url: string; alt: string; tintable: boolean } {
  // A photo belongs to a colour: any option of that colour (with or without niqab) shows it.
  const sameColor = (variantId: string | null) =>
    Boolean(variant?.colorId) && product.variants.find((entry) => entry.id === variantId)?.colorId === variant?.colorId;
  const variantImage = variant
    ? (product.images.find((image) => image.variantId === variant.id) ??
      product.images.find((image) => sameColor(image.variantId)))
    : undefined;
  // A colour without its own photo shows the general photo (the colour chart), not another colour.
  const general = product.images.find((entry) => !entry.variantId);
  const image = variantImage ?? general ?? (variant?.colorId ? undefined : product.images[0]);
  if (!image)
    return { url: "/hero-fallback.svg", alt: product.nameAr, tintable: false };
  return {
    url: image.url,
    alt: image.alt,
    tintable: image.neutral && !variantImage,
  };
}

/**
 * The photos of one colour, in their order: the first is the front, the second the back (owner, 2026-12-09:
 * both are always shown side by side). Empty when the colour has no photos of its own.
 */
export function colorPhotos(product: Product, colorId: string | null): { url: string; alt: string }[] {
  if (!colorId) return [];
  const colorOf = (variantId: string | null) => product.variants.find((entry) => entry.id === variantId)?.colorId;
  return product.images
    .filter((image) => colorOf(image.variantId) === colorId)
    .map((image) => ({ url: image.url, alt: image.alt }));
}

/** A colour is sold out when none of its options can be bought (the owner's switch in the admin). */
export const colorSoldOut = (product: Product, colorId: string | null) => {
  const ofColor = product.variants.filter((variant) => variant.colorId === colorId);
  return ofColor.length > 0 && ofColor.every((variant) => !variant.available);
};

/** Every option of every colour is sold out. */
export const productSoldOut = (product: Product) =>
  product.variants.length > 0 && product.variants.every((variant) => !variant.available);

/**
 * The variant matching the selected colour and size, sold out or not: the page shows a sold-out
 * pick as «خلصان» rather than silently switching to another colour.
 */
export function variantFor(
  product: Product,
  colorId: string | null,
  size: string | null,
): Variant | undefined {
  const matches = product.variants.filter(
    (variant) =>
      (colorId === null || variant.colorId === colorId) &&
      (size === null || variant.size === size),
  );
  // No silent fallback to another colour: an impossible pick shows "unavailable" instead.
  return matches[0];
}

export const sizesForColor = (product: Product, colorId: string | null) => {
  const sizes: string[] = [];
  for (const variant of product.variants)
    if (
      (colorId === null || variant.colorId === colorId) &&
      variant.size &&
      !sizes.includes(variant.size)
    )
      sizes.push(variant.size);
  return sizes;
};

export const orderStatusText: Record<string, { ar: string; en: string }> = {
  PENDING: { ar: "قيد الانتظار", en: "Pending" },
  CONFIRMED: { ar: "مؤكد", en: "Confirmed" },
  PREPARING: { ar: "قيد التجهيز", en: "Preparing" },
  SHIPPED: { ar: "تم الشحن", en: "Shipped" },
  DELIVERED: { ar: "تم التسليم", en: "Delivered" },
  CANCELLED: { ar: "ملغي", en: "Cancelled" },
  RETURNED: { ar: "مُرتجع", en: "Returned" },
};

export const statusLabel = (status: string, locale: Locale) =>
  orderStatusText[status]?.[locale] ?? status;

/** Digits only, so a stored number like "+20 100 000 0000" still builds a link. */
export const whatsappLink = (phone: string, message?: string) => {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
};
