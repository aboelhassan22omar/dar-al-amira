import {
  deriveBadge,
  discountPercent,
  sortByColorPreference,
  sortPhotosByColorPreference,
  coverColorFor,
  type BadgeKey,
} from "@amira/commerce";
import type { Prisma } from "@amira/database";

/**
 * One place turns database rows into the shapes the storefront renders. Keeping
 * the mapping here means a Prisma column rename cannot leak into the UI, and the
 * storefront never has to know about `priceAdjustment` arithmetic.
 */

export const productInclude = {
  category: true,
  images: { orderBy: { position: "asc" } },
  variants: {
    where: { active: true },
    // Colours in the owner's order, then the cheapest option first (for example "without niqab").
    orderBy: [{ color: { position: "asc" } }, { priceAdjustment: "asc" }, { sku: "asc" }],
    include: { color: true },
  },
} satisfies Prisma.ProductInclude;

export const productCardInclude = {
  category: true,
  // Enough for one photo per colour, so a card's colour swatches can show each colour.
  images: { orderBy: { position: "asc" }, take: 60 },
  variants: {
    where: { active: true },
    // Colours in the owner's order, then the cheapest option first (for example "without niqab").
    orderBy: [{ color: { position: "asc" } }, { priceAdjustment: "asc" }, { sku: "asc" }],
    include: { color: true },
  },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export type ColorDto = {
  id: string;
  internalName: string;
  nameAr: string;
  nameEn: string | null;
  hex: string;
};

export type VariantDto = {
  id: string;
  sku: string;
  size: string | null;
  colorId: string | null;
  price: number;
  priceAdjustment: number;
  available: boolean;
};

export type ProductDto = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  shortDescription: string;
  shortDescriptionEn: string | null;
  description: string;
  descriptionEn: string | null;
  material: string | null;
  fabric: string | null;
  careInstructions: string | null;
  price: number;
  compareAtPrice: number | null;
  discountPercent: number;
  badge: BadgeKey;
  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;
  isDemo: boolean;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  category: {
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string | null;
    accent: string | null;
  };
  images: {
    id: string;
    url: string;
    alt: string;
    neutral: boolean;
    variantId: string | null;
  }[];
  colors: ColorDto[];
  sizes: string[];
  variants: VariantDto[];
  inStock: boolean;
  totalStock: number;
  priceRange: { min: number; max: number };
};

export function toColorDto(color: {
  id: string;
  internalName: string;
  nameAr: string;
  nameEn: string | null;
  hex: string;
}): ColorDto {
  return {
    id: color.id,
    internalName: color.internalName,
    nameAr: color.nameAr,
    nameEn: color.nameEn,
    hex: color.hex,
  };
}

export function toProductDto(product: ProductRow): ProductDto {
  // Calm colours first, loud ones last (owner, 2026-12-12), whatever order the photos were saved in:
  // the first photo is the cover on cards, the product page, the home page and the share picture.
  // Within the same rank a product keeps the order of its photos (colours are shared between products,
  // so their global position is another product's order). Applies to products added in the admin too.
  const colorOfImage = (image: { variantId: string | null }) => {
    const color = product.variants.find((variant) => variant.id === image.variantId)?.color;
    return color ? { key: color.id, nameAr: color.nameAr } : null;
  };
  const cover = coverColorFor(product.slug);
  const images = sortPhotosByColorPreference(product.images, colorOfImage, cover);
  const photoRank = new Map<string, number>();
  for (const [index, image] of images.entries()) {
    const color = colorOfImage(image);
    if (color && !photoRank.has(color.key)) photoRank.set(color.key, index);
  }
  const productColors = new Map<string, { id: string; nameAr: string }>();
  for (const variant of product.variants) if (variant.color) productColors.set(variant.color.id, variant.color);
  const colorOrder = new Map(
    sortByColorPreference(
      [...productColors.values()].sort((a, b) => (photoRank.get(a.id) ?? 10_000) - (photoRank.get(b.id) ?? 10_000)),
      (color) => color.nameAr,
      cover,
    ).map((color, index) => [color.id, index]),
  );
  const rank = (colorId: string | null) => (colorId ? (colorOrder.get(colorId) ?? 10_000) : 10_000);
  const ordered = [...product.variants].sort(
    (a, b) => rank(a.colorId) - rank(b.colorId) || a.priceAdjustment - b.priceAdjustment || a.sku.localeCompare(b.sku),
  );

  const variants: VariantDto[] = ordered.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    size: variant.size,
    colorId: variant.colorId,
    price: product.price + variant.priceAdjustment,
    priceAdjustment: variant.priceAdjustment,
    // Sold out (the owner's switch in the admin) stays listed, struck through, but cannot be bought.
    available: variant.active && !variant.soldOut,
  }));

  const colors: ColorDto[] = [];
  for (const variant of ordered)
    if (
      variant.color &&
      !colors.some((color) => color.id === variant.color!.id)
    )
      colors.push(toColorDto(variant.color));

  const sizes: string[] = [];
  for (const variant of ordered)
    if (variant.size && !sizes.includes(variant.size)) sizes.push(variant.size);

  const prices = variants.length
    ? variants.map((variant) => variant.price)
    : [product.price];

  return {
    id: product.id,
    slug: product.slug,
    nameAr: product.nameAr,
    nameEn: product.nameEn,
    shortDescription: product.shortDescription,
    shortDescriptionEn: product.shortDescriptionEn,
    description: product.description,
    descriptionEn: product.descriptionEn,
    material: product.material,
    fabric: product.fabric,
    careInstructions: product.careInstructions,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    discountPercent: discountPercent(product.price, product.compareAtPrice),
    badge: deriveBadge(product),
    featured: product.featured,
    bestseller: product.bestseller,
    newArrival: product.newArrival,
    isDemo: product.isDemo,
    tags: product.tags,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    category: {
      id: product.category.id,
      slug: product.category.slug,
      nameAr: product.category.nameAr,
      nameEn: product.category.nameEn,
      accent: product.category.accent,
    },
    images: images.map((image) => ({
      id: image.id,
      url: image.url,
      alt: image.alt,
      neutral: image.neutral,
      variantId: image.variantId,
    })),
    colors,
    sizes,
    variants,
    inStock: variants.some((variant) => variant.available),
    totalStock: 0,
    priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
  };
}

export type CategoryDto = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  imageUrl: string | null;
  accent: string | null;
  icon: string | null;
  featured: boolean;
  showInNav: boolean;
  position: number;
  parentId: string | null;
  productCount?: number;
  children?: CategoryDto[];
};

export function toCategoryDto(
  category: {
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string | null;
    description: string | null;
    descriptionEn: string | null;
    imageUrl: string | null;
    accent: string | null;
    icon: string | null;
    featured: boolean;
    showInNav: boolean;
    position: number;
    parentId: string | null;
    _count?: { products: number };
  },
  children: CategoryDto[] = [],
): CategoryDto {
  return {
    id: category.id,
    slug: category.slug,
    nameAr: category.nameAr,
    nameEn: category.nameEn,
    description: category.description,
    descriptionEn: category.descriptionEn,
    imageUrl: category.imageUrl,
    accent: category.accent,
    icon: category.icon,
    featured: category.featured,
    showInNav: category.showInNav,
    position: category.position,
    parentId: category.parentId,
    ...(category._count ? { productCount: category._count.products } : {}),
    ...(children.length ? { children } : {}),
  };
}

export type ReviewDto = {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  isDemo: boolean;
  createdAt: string;
};

export function toReviewDto(review: {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  isDemo: boolean;
  createdAt: Date;
}): ReviewDto {
  return {
    id: review.id,
    customerName: review.customerName,
    rating: review.rating,
    comment: review.comment,
    verifiedPurchase: review.verifiedPurchase,
    isDemo: review.isDemo,
    createdAt: review.createdAt.toISOString(),
  };
}

export function ratingSummary(reviews: { rating: number }[]) {
  if (!reviews.length) return { average: 0, count: 0 };
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return {
    average: Math.round((total / reviews.length) * 10) / 10,
    count: reviews.length,
  };
}
