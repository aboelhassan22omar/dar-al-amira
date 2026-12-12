/**
 * Pure commerce rules. Nothing here touches the database or the network, so the
 * same functions run in unit tests, in the API request path and (for display
 * only) in the storefront. Money is always integer piastres.
 */

export * from "./colors";

export type PricingLine = {
  unitPrice: number;
  quantity: number;
  categoryId?: string;
  productId?: string;
};

export type CouponRule = {
  type: "PERCENT" | "FIXED";
  /** PERCENT: whole percent, 1–100. FIXED: piastres off the eligible total. */
  value: number;
  minCartValue?: number | null | undefined;
  productIds?: string[];
  categoryIds?: string[];
};

export type PricingTotals = {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
};

export function calculatePricing(
  lines: PricingLine[],
  shipping: number,
  coupon?: CouponRule,
): PricingTotals {
  if (
    lines.some(
      (line) =>
        !Number.isInteger(line.unitPrice) ||
        line.unitPrice < 0 ||
        !Number.isInteger(line.quantity) ||
        line.quantity < 1,
    )
  )
    throw new Error("INVALID_CART_LINE");
  if (!Number.isInteger(shipping) || shipping < 0)
    throw new Error("INVALID_SHIPPING");

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  const eligible = coupon
    ? lines.filter(
        (line) =>
          (!coupon.productIds?.length ||
            (line.productId && coupon.productIds.includes(line.productId))) &&
          (!coupon.categoryIds?.length ||
            (line.categoryId && coupon.categoryIds.includes(line.categoryId))),
      )
    : [];
  const eligibleTotal = eligible.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  let discount = 0;
  if (coupon && subtotal >= (coupon.minCartValue ?? 0)) {
    discount =
      coupon.type === "PERCENT"
        ? Math.floor((eligibleTotal * Math.min(Math.max(coupon.value, 0), 100)) / 100)
        : Math.min(coupon.value, eligibleTotal);
  }

  return {
    subtotal,
    discount,
    shipping,
    total: Math.max(0, subtotal - discount + shipping),
  };
}

export function freeShippingProgress(subtotal: number, threshold: number) {
  const remaining = Math.max(0, threshold - subtotal);
  return {
    reached: remaining === 0,
    remaining,
    percent:
      threshold <= 0
        ? 100
        : Math.min(100, Math.round((subtotal / threshold) * 100)),
  };
}

/* ------------------------------------------------------------------- coupons */

export type CouponRecord = {
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minCartValue?: number | null | undefined;
  startsAt?: Date | null;
  endsAt?: Date | null;
  usageLimit?: number | null;
  perCustomerLimit?: number | null;
  usageCount: number;
  active: boolean;
  productIds?: string[];
  categoryIds?: string[];
};

export type CouponRejection =
  | "NOT_FOUND"
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "USAGE_LIMIT"
  | "CUSTOMER_LIMIT"
  | "MIN_CART"
  | "NO_ELIGIBLE_ITEMS";

export const couponRejectionMessages: Record<CouponRejection, string> = {
  NOT_FOUND: "هذا الكود غير موجود",
  INACTIVE: "هذا الكود غير مفعّل حاليًا",
  NOT_STARTED: "لم يبدأ العمل بهذا الكود بعد",
  EXPIRED: "انتهت صلاحية هذا الكود",
  USAGE_LIMIT: "استُنفد عدد استخدامات هذا الكود",
  CUSTOMER_LIMIT: "استخدمتِ هذا الكود بالعدد المسموح",
  MIN_CART: "قيمة السلة أقل من الحد المطلوب لهذا الكود",
  NO_ELIGIBLE_ITEMS: "لا ينطبق هذا الكود على القطع الموجودة في السلة",
};

/**
 * Discounts are only ever decided here and re-checked at checkout: a code that
 * passed while browsing can still be refused if it expired in the meantime.
 */
export function validateCoupon(
  coupon: CouponRecord | null | undefined,
  context: {
    lines: PricingLine[];
    now?: Date;
    customerUsage?: number;
  },
): { ok: true; coupon: CouponRecord } | { ok: false; reason: CouponRejection } {
  if (!coupon) return { ok: false, reason: "NOT_FOUND" };
  const now = context.now ?? new Date();
  if (!coupon.active) return { ok: false, reason: "INACTIVE" };
  if (coupon.startsAt && coupon.startsAt > now)
    return { ok: false, reason: "NOT_STARTED" };
  if (coupon.endsAt && coupon.endsAt < now) return { ok: false, reason: "EXPIRED" };
  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit)
    return { ok: false, reason: "USAGE_LIMIT" };
  if (
    coupon.perCustomerLimit != null &&
    (context.customerUsage ?? 0) >= coupon.perCustomerLimit
  )
    return { ok: false, reason: "CUSTOMER_LIMIT" };

  const subtotal = context.lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  if (coupon.minCartValue != null && subtotal < coupon.minCartValue)
    return { ok: false, reason: "MIN_CART" };

  const restricted =
    Boolean(coupon.productIds?.length) || Boolean(coupon.categoryIds?.length);
  if (restricted) {
    const hasEligible = context.lines.some(
      (line) =>
        (!coupon.productIds?.length ||
          (line.productId && coupon.productIds.includes(line.productId))) &&
        (!coupon.categoryIds?.length ||
          (line.categoryId && coupon.categoryIds.includes(line.categoryId))),
    );
    if (!hasEligible) return { ok: false, reason: "NO_ELIGIBLE_ITEMS" };
  }

  return { ok: true, coupon };
}

/* ------------------------------------------------------------------ shipping */

export type ShippingZoneRule = {
  id: string;
  name: string;
  governorates: string[];
  areas?: string[];
  rate: number;
  minDays: number;
  maxDays: number;
  active?: boolean;
};

export type ShippingConfig = {
  defaultRate: number;
  freeThreshold: number;
  /** The shipping offer: piastres taken off every zone's price (owner, 2026-12-13: 10 EGP). */
  discount?: number;
  /**
   * Order-value tiers (owner, 2026-12-13): from `minSubtotal` (piastres, the pieces before shipping)
   * shipping costs `percent`% less than the zone price (100 = free). Applied on the zone price, not on
   * top of `discount`; she always pays the lowest of the two.
   */
  tiers?: ShippingTier[];
  zones?: ShippingZoneRule[];
};

export type ShippingTier = { minSubtotal: number; percent: number };

export type ShippingQuote = {
  /** What she pays for shipping: the zone price less the offer (0 when free). */
  rate: number;
  /** The zone price before the offer, shown struck through next to `rate`. */
  originalRate: number;
  /** originalRate - rate: what the offer (or free shipping) saves her. */
  offerDiscount: number;
  /** The order-value tier that set the price (its percent; 100 = free), or null for the flat offer. */
  offerPercent: number | null;
  free: boolean;
  zoneId: string | null;
  zoneName: string | null;
  minDays: number | null;
  maxDays: number | null;
};

/** Arabic place names arrive with inconsistent spacing and diacritics. */
const normalizePlace = (value: string) =>
  value
    .trim()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("ar");

export function resolveShippingZone(
  config: ShippingConfig,
  destination: { governorate: string; area?: string },
): ShippingZoneRule | null {
  const governorate = normalizePlace(destination.governorate);
  const area = destination.area ? normalizePlace(destination.area) : "";
  const zones = (config.zones ?? []).filter((zone) => zone.active !== false);

  // A zone that names areas is more specific, so it is considered first.
  const areaMatch = zones.find(
    (zone) =>
      zone.governorates.some((value) => normalizePlace(value) === governorate) &&
      Boolean(zone.areas?.length) &&
      zone.areas!.some((value) => normalizePlace(value) === area),
  );
  if (areaMatch) return areaMatch;

  return (
    zones.find(
      (zone) =>
        zone.governorates.some((value) => normalizePlace(value) === governorate) &&
        !zone.areas?.length,
    ) ?? null
  );
}

/** A zone price after the shipping offer; never below zero. */
export function shippingOfferRate(rate: number, discount = 0) {
  return Math.max(0, rate - Math.max(0, discount));
}

/**
 * The zone price after an order-value tier's percent off (100 = free), down to a whole pound in her
 * favour (75 -> 37, not 37.50: the store shows whole pounds).
 */
export function shippingTierRate(rate: number, percent: number) {
  const exact = (rate * (100 - Math.min(Math.max(percent, 0), 100))) / 100;
  return Math.max(0, Math.floor(exact / 100) * 100);
}

const sortedTiers = (tiers: ShippingTier[] = []) =>
  tiers.filter((tier) => tier.percent > 0).sort((a, b) => a.minSubtotal - b.minSubtotal || a.percent - b.percent);

/** The best tier the pieces' subtotal has reached, or null. */
export function shippingTierFor(subtotal: number, tiers?: ShippingTier[]): ShippingTier | null {
  return (
    sortedTiers(tiers)
      .filter((tier) => subtotal >= tier.minSubtotal)
      .sort((a, b) => b.percent - a.percent)[0] ?? null
  );
}

/**
 * For the bag's nudge (no shipping price, only how far the next tier is): the tier reached and the next
 * better one with what is still missing.
 */
export function shippingTierProgress(subtotal: number, tiers?: ShippingTier[]) {
  const current = shippingTierFor(subtotal, tiers);
  const next =
    sortedTiers(tiers).find((tier) => tier.minSubtotal > subtotal && tier.percent > (current?.percent ?? 0)) ?? null;
  return {
    current,
    next: next ? { ...next, remaining: next.minSubtotal - subtotal } : null,
  };
}

export function quoteShipping(
  config: ShippingConfig,
  subtotal: number,
  destination?: { governorate: string; area?: string },
): ShippingQuote {
  const zone = destination ? resolveShippingZone(config, destination) : null;
  const baseRate = zone?.rate ?? config.defaultRate;
  const flat = shippingOfferRate(baseRate, config.discount);
  const tier = shippingTierFor(subtotal, config.tiers);
  const tierRate = tier ? shippingTierRate(baseRate, tier.percent) : Number.POSITIVE_INFINITY;
  const thresholdFree = config.freeThreshold > 0 && subtotal >= config.freeThreshold;
  // The best price for her wins.
  const rate = thresholdFree ? 0 : Math.min(flat, tierRate);
  return {
    rate,
    originalRate: baseRate,
    offerDiscount: baseRate - rate,
    offerPercent: thresholdFree ? 100 : tier && tierRate <= flat ? tier.percent : null,
    free: rate === 0,
    zoneId: zone?.id ?? null,
    zoneName: zone?.name ?? null,
    minDays: zone?.minDays ?? null,
    maxDays: zone?.maxDays ?? null,
  };
}

/* ----------------------------------------------------------------- inventory */

export type StockState = "in-stock" | "low-stock" | "out-of-stock";

export function stockState(stock: number, lowStockThreshold = 3): StockState {
  if (stock <= 0) return "out-of-stock";
  if (stock <= lowStockThreshold) return "low-stock";
  return "in-stock";
}

/* -------------------------------------------------------------------- badges */

export type BadgeKey = "bestseller" | "sale" | "new" | "selected" | null;

/**
 * One badge per card at most: the most useful claim wins, so a bestselling item
 * on sale still reads as a bestseller rather than competing labels.
 */
export function deriveBadge(product: {
  bestseller?: boolean;
  compareAtPrice?: number | null;
  price?: number;
  newArrival?: boolean;
  featured?: boolean;
}): BadgeKey {
  if (product.bestseller) return "bestseller";
  if (
    product.compareAtPrice != null &&
    product.price != null &&
    product.compareAtPrice > product.price
  )
    return "sale";
  if (product.newArrival) return "new";
  if (product.featured) return "selected";
  return null;
}

export function discountPercent(price: number, compareAtPrice?: number | null) {
  if (compareAtPrice == null || compareAtPrice <= price) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

/* --------------------------------------------------------------------- orders */

export type OrderStatusName =
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED";

/**
 * Fulfilment moves forward, or to a terminal state. Jumping from PENDING to
 * DELIVERED would hide the preparation step from the order history, so it is
 * refused rather than silently recorded.
 */
const transitions: Record<OrderStatusName, readonly OrderStatusName[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

export const nextStatuses = (status: OrderStatusName) => transitions[status];

export const canTransition = (
  from: OrderStatusName,
  to: OrderStatusName,
): boolean => transitions[from].includes(to);

/** Stock is released again when an order is cancelled or returned. */
export const statusReleasesStock = (status: OrderStatusName) =>
  status === "CANCELLED" || status === "RETURNED";

export function orderNumber(date = new Date(), suffix?: string) {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  const tail =
    suffix ??
    Math.floor(Math.random() * 0xffffff)
      .toString(16)
      .toUpperCase()
      .padStart(6, "0");
  return `MA-${day}-${tail}`;
}

/* ---------------------------------------------------------------- authoring */

export function slugifyArabic(value: string) {
  return value
    .trim()
    .normalize("NFKD")
    .replace(/[ً-ٟ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

export function productSuggestions(
  name: string,
  sequence = Date.now() % 100000,
) {
  const slug = slugifyArabic(name);
  return {
    slug,
    sku: `MA-${String(sequence).padStart(5, "0")}`,
    seoTitle: `${name} | دار الأميرة`,
    seoDescription: `اكتشفي ${name} بتفاصيل هادئة وخامة منتقاة. تسوّقي بسهولة مع الدفع عند الاستلام.`,
    shortDescription: `${name} بتصميم محتشم وانسيابي، صُنع ليمنحك راحة وأناقة هادئة طوال اليوم.`,
    tags: [...new Set(name.split(/\s+/).filter(Boolean))],
  };
}

/* ------------------------------------------------------ merchandising order */

/**
 * Real sales start ordering the store only once there are this many orders (owner, 2026-12-12):
 * before that, one or two orders would be noise and the owner's curated rank is the better guess.
 */
export const SALES_ORDER_MIN_ORDERS = 5;

export type MerchandisingCandidate = {
  id: string;
  /** The owner's rank (Product.position): 1 is shown first; 0 means "not ranked yet" and goes after the ranked pieces. */
  position: number;
  publishedAt?: Date | string | null;
};

/**
 * The order customers see the pieces in (owner, 2026-12-12: "what sells the most comes first"):
 *
 *   1. once the store has `SALES_ORDER_MIN_ORDERS` real orders, the units each piece sold (most first);
 *   2. the owner's rank (`position`, 1 first; 0 = unranked, after every ranked piece);
 *   3. the newest first, so an unranked new piece still has a fair place.
 */
export function merchandisingOrder<T extends MerchandisingCandidate>(
  products: T[],
  sales: { unitsSold: ReadonlyMap<string, number>; orders: number } = { unitsSold: new Map(), orders: 0 },
): T[] {
  const useSales = sales.orders >= SALES_ORDER_MIN_ORDERS;
  const rank = (product: T) => (product.position > 0 ? product.position : Number.MAX_SAFE_INTEGER);
  const time = (product: T) => (product.publishedAt ? new Date(product.publishedAt).getTime() : 0);
  return [...products].sort(
    (a, b) =>
      (useSales ? (sales.unitsSold.get(b.id) ?? 0) - (sales.unitsSold.get(a.id) ?? 0) : 0) ||
      rank(a) - rank(b) ||
      time(b) - time(a) ||
      a.id.localeCompare(b.id),
  );
}

/* ------------------------------------------------------ recommendation order */

/**
 * Deterministic recommendations: same category first, then a shared colour,
 * then bestsellers; ties keep the input order (pass the candidates in `merchandisingOrder`).
 * No behavioural model, so the result is explainable.
 */
export function rankRecommendations<
  T extends {
    id: string;
    categoryId: string;
    bestseller?: boolean;
    featured?: boolean;
    colorIds?: string[];
  },
>(candidates: T[], reference: { id: string; categoryId: string; colorIds?: string[] }) {
  const referenceColors = new Set(reference.colorIds ?? []);
  return candidates
    .filter((candidate) => candidate.id !== reference.id)
    .map((candidate) => {
      let score = 0;
      if (candidate.categoryId === reference.categoryId) score += 4;
      if (candidate.colorIds?.some((id) => referenceColors.has(id))) score += 2;
      if (candidate.bestseller) score += 1;
      if (candidate.featured) score += 1;
      return { candidate, score };
    })
    // Equal scores keep the order they came in: callers pass the store's merchandising order.
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.candidate);
}
