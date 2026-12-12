import {
  calculatePricing,
  couponRejectionMessages,
  freeShippingProgress,
  quoteShipping,
  shippingTierProgress,
  validateCoupon,
  type CouponRejection,
  type PricingLine,
  type ShippingQuote,
} from "@amira/commerce";
import { prisma, type Prisma } from "@amira/database";
import { notFound } from "./errors.js";
import { readShippingSettings } from "./settings.js";

export const cartInclude = {
  items: {
    orderBy: { id: "asc" },
    include: {
      variant: {
        include: {
          color: true,
          product: {
            include: {
              // All photos with their colour, so a line shows the colour she chose, not the product's first photo.
              images: { orderBy: { position: "asc" }, include: { variant: { select: { colorId: true } } } },
              category: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

export type CartRow = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

export type Destination = { governorate: string; area?: string };

export type CartItemDto = {
  variantId: string;
  productId: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  sku: string;
  size: string | null;
  color: {
    id: string;
    nameAr: string;
    nameEn: string | null;
    hex: string;
  } | null;
  image: { url: string; alt: string; neutral: boolean } | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  maxQuantity: number;
  /** The owner marked this colour/option sold out after it went into the cart: it cannot be ordered. */
  soldOut: boolean;
};

export type CartDto = {
  token: string;
  items: CartItemDto[];
  itemCount: number;
  coupon:
    | { code: string; applied: true; discount: number }
    | { code: string; applied: false; reason: CouponRejection; message: string }
    | null;
  summary: {
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    currency: string;
  };
  freeShipping: ReturnType<typeof freeShippingProgress> & { threshold: number };
  shippingQuote: ShippingQuote;
  /** The order-value shipping tiers for the bag's nudge: amounts to reach, never a shipping price. */
  shippingOffer: ReturnType<typeof shippingTierProgress>;
  destination: Destination | null;
};

export async function loadCart(token: string): Promise<CartRow> {
  const cart = await prisma.cart.findUnique({
    where: { token },
    include: cartInclude,
  });
  if (!cart) throw notFound("السلة غير موجودة", "CART_NOT_FOUND");
  return cart;
}

const toLines = (cart: CartRow): PricingLine[] =>
  cart.items.map((item) => ({
    unitPrice: item.variant.product.price + item.variant.priceAdjustment,
    quantity: item.quantity,
    productId: item.variant.productId,
    categoryId: item.variant.product.categoryId,
  }));

/**
 * Builds the authoritative view of a cart: prices are read from the catalogue,
 * the coupon is re-validated on every read, and shipping is quoted from the
 * settings zones. The browser never supplies money.
 */
export async function summariseCart(
  cart: CartRow,
  destination?: Destination | null,
): Promise<CartDto> {
  const shippingSettings = await readShippingSettings();
  const lines = toLines(cart);
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  let coupon: CartDto["coupon"] = null;
  let couponRule: Parameters<typeof calculatePricing>[2];
  if (cart.couponCode) {
    const record = await prisma.coupon.findUnique({
      where: { code: cart.couponCode },
      include: { products: true, categories: true },
    });
    const customerUsage = cart.customerId
      ? await prisma.order.count({
          where: { customerId: cart.customerId, couponCode: cart.couponCode },
        })
      : 0;
    const result = validateCoupon(
      record
        ? {
            code: record.code,
            type: record.type,
            value: record.value,
            minCartValue: record.minCartValue,
            startsAt: record.startsAt,
            endsAt: record.endsAt,
            usageLimit: record.usageLimit,
            perCustomerLimit: record.perCustomerLimit,
            usageCount: record.usageCount,
            active: record.active,
            productIds: record.products.map((entry) => entry.productId),
            categoryIds: record.categories.map((entry) => entry.categoryId),
          }
        : null,
      { lines, customerUsage },
    );
    if (result.ok) {
      couponRule = {
        type: result.coupon.type,
        value: result.coupon.value,
        minCartValue: result.coupon.minCartValue,
        ...(result.coupon.productIds?.length
          ? { productIds: result.coupon.productIds }
          : {}),
        ...(result.coupon.categoryIds?.length
          ? { categoryIds: result.coupon.categoryIds }
          : {}),
      };
    } else {
      coupon = {
        code: cart.couponCode,
        applied: false,
        reason: result.reason,
        message: couponRejectionMessages[result.reason],
      };
    }
  }

  const quote = quoteShipping(
    shippingSettings,
    subtotal,
    destination ?? undefined,
  );
  const totals = calculatePricing(lines, quote.rate, couponRule);
  if (cart.couponCode && couponRule)
    coupon = {
      code: cart.couponCode,
      applied: true,
      discount: totals.discount,
    };

  const items: CartItemDto[] = cart.items.map((item) => {
    const unitPrice = item.variant.product.price + item.variant.priceAdjustment;
    const images = item.variant.product.images;
    const image =
      (item.variant.colorId && images.find((entry) => entry.variant?.colorId === item.variant.colorId)) ||
      images.find((entry) => !entry.variantId) ||
      images[0];
    return {
      variantId: item.variantId,
      productId: item.variant.productId,
      slug: item.variant.product.slug,
      nameAr: item.variant.product.nameAr,
      nameEn: item.variant.product.nameEn,
      sku: item.variant.sku,
      size: item.variant.size,
      color: item.variant.color
        ? {
            id: item.variant.color.id,
            nameAr: item.variant.color.nameAr,
            nameEn: item.variant.color.nameEn,
            hex: item.variant.color.hex,
          }
        : null,
      image: image
        ? { url: image.url, alt: image.alt, neutral: image.neutral }
        : null,
      unitPrice,
      quantity: item.quantity,
      lineTotal: unitPrice * item.quantity,
      maxQuantity: 20,
      // Hidden by the owner (a sold-out colour, a switched-off option, or the whole product taken off
      // the store): it stays visible in the bag, marked, and the checkout refuses it.
      soldOut: item.variant.soldOut || !item.variant.active || item.variant.product.status !== "ACTIVE",
    };
  });

  return {
    token: cart.token,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    coupon,
    summary: {
      ...totals,
      currency: shippingSettings.currency,
    },
    freeShipping: {
      ...freeShippingProgress(subtotal, shippingSettings.freeThreshold),
      threshold: shippingSettings.freeThreshold,
    },
    shippingQuote: quote,
    shippingOffer: shippingTierProgress(subtotal, shippingSettings.tiers),
    destination: destination ?? null,
  };
}
