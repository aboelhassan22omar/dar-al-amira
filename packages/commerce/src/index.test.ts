import { describe, expect, it } from "vitest";
import {
  calculatePricing,
  canTransition,
  deriveBadge,
  discountPercent,
  freeShippingProgress,
  nextStatuses,
  orderNumber,
  quoteShipping,
  merchandisingOrder,
  rankRecommendations,
  SALES_ORDER_MIN_ORDERS,
  resolveShippingZone,
  slugifyArabic,
  stockState,
  validateCoupon,
  type ShippingConfig,
} from "./index";

const shipping: ShippingConfig = {
  defaultRate: 6500,
  freeThreshold: 150000,
  zones: [
    {
      id: "cairo",
      name: "القاهرة والجيزة",
      governorates: ["القاهرة", "الجيزة"],
      areas: [],
      rate: 5500,
      minDays: 1,
      maxDays: 3,
      active: true,
    },
    {
      id: "cairo-newcairo",
      name: "القاهرة الجديدة",
      governorates: ["القاهرة"],
      areas: ["التجمع الخامس"],
      rate: 4500,
      minDays: 1,
      maxDays: 2,
      active: true,
    },
    {
      id: "paused",
      name: "موقوفة",
      governorates: ["أسوان"],
      areas: [],
      rate: 100,
      minDays: 1,
      maxDays: 2,
      active: false,
    },
  ],
};

describe("pricing", () => {
  it("calculates server totals in integer piastres", () =>
    expect(
      calculatePricing([{ unitPrice: 10000, quantity: 2, productId: "p" }], 2500, {
        type: "PERCENT",
        value: 10,
        productIds: ["p"],
      }),
    ).toEqual({ subtotal: 20000, discount: 2000, shipping: 2500, total: 20500 }));

  it("caps a fixed discount at the eligible total", () =>
    expect(
      calculatePricing([{ unitPrice: 1000, quantity: 1, productId: "p" }], 0, {
        type: "FIXED",
        value: 5000,
      }).total,
    ).toBe(0));

  it("applies a percentage only to eligible lines", () =>
    expect(
      calculatePricing(
        [
          { unitPrice: 10000, quantity: 1, productId: "included" },
          { unitPrice: 10000, quantity: 1, productId: "excluded" },
        ],
        0,
        { type: "PERCENT", value: 50, productIds: ["included"] },
      ).discount,
    ).toBe(5000));

  it("ignores a coupon below its minimum cart value", () =>
    expect(
      calculatePricing([{ unitPrice: 1000, quantity: 1 }], 0, {
        type: "FIXED",
        value: 500,
        minCartValue: 5000,
      }).discount,
    ).toBe(0));

  it("rejects fractional or negative lines", () => {
    expect(() => calculatePricing([{ unitPrice: 10.5, quantity: 1 }], 0)).toThrow(
      "INVALID_CART_LINE",
    );
    expect(() => calculatePricing([{ unitPrice: 100, quantity: 1 }], -1)).toThrow(
      "INVALID_SHIPPING",
    );
  });

  it("reports free shipping progress", () =>
    expect(freeShippingProgress(30000, 50000)).toEqual({
      reached: false,
      remaining: 20000,
      percent: 60,
    }));
});

describe("coupons", () => {
  const base = {
    code: "AMIRA10",
    type: "PERCENT" as const,
    value: 10,
    usageCount: 0,
    active: true,
  };
  const lines = [{ unitPrice: 60000, quantity: 1, productId: "p", categoryId: "c" }];

  it("accepts a live coupon", () =>
    expect(validateCoupon(base, { lines }).ok).toBe(true));

  it("refuses an unknown code", () =>
    expect(validateCoupon(null, { lines })).toEqual({
      ok: false,
      reason: "NOT_FOUND",
    }));

  it("refuses an expired window", () =>
    expect(
      validateCoupon(
        { ...base, endsAt: new Date("2020-01-01") },
        { lines, now: new Date("2026-09-19") },
      ),
    ).toEqual({ ok: false, reason: "EXPIRED" }));

  it("refuses a future window", () =>
    expect(
      validateCoupon(
        { ...base, startsAt: new Date("2030-01-01") },
        { lines, now: new Date("2026-09-19") },
      ),
    ).toEqual({ ok: false, reason: "NOT_STARTED" }));

  it("enforces the global usage limit", () =>
    expect(
      validateCoupon({ ...base, usageLimit: 5, usageCount: 5 }, { lines }),
    ).toEqual({ ok: false, reason: "USAGE_LIMIT" }));

  it("enforces the per-customer limit", () =>
    expect(
      validateCoupon({ ...base, perCustomerLimit: 1 }, { lines, customerUsage: 1 }),
    ).toEqual({ ok: false, reason: "CUSTOMER_LIMIT" }));

  it("enforces the minimum cart value", () =>
    expect(validateCoupon({ ...base, minCartValue: 100000 }, { lines })).toEqual({
      ok: false,
      reason: "MIN_CART",
    }));

  it("refuses when no line matches the restriction", () =>
    expect(
      validateCoupon({ ...base, productIds: ["other"] }, { lines }),
    ).toEqual({ ok: false, reason: "NO_ELIGIBLE_ITEMS" }));
});

describe("shipping", () => {
  it("prefers the zone that names the area", () =>
    expect(
      resolveShippingZone(shipping, {
        governorate: "القاهرة",
        area: "التجمع الخامس",
      })?.id,
    ).toBe("cairo-newcairo"));

  it("falls back to the governorate zone", () =>
    expect(
      resolveShippingZone(shipping, { governorate: "الجيزة", area: "الدقي" })?.id,
    ).toBe("cairo"));

  it("normalises Arabic spelling variants", () =>
    expect(
      resolveShippingZone(shipping, { governorate: "  القاهره " })?.id,
    ).toBe("cairo"));

  it("skips inactive zones and uses the default rate", () =>
    expect(quoteShipping(shipping, 10000, { governorate: "أسوان" })).toMatchObject({
      rate: 6500,
      zoneId: null,
    }));

  it("charges nothing once the free threshold is reached", () =>
    expect(quoteShipping(shipping, 150000, { governorate: "القاهرة" })).toMatchObject(
      { rate: 0, free: true, zoneId: "cairo" },
    ));
});

describe("inventory and badges", () => {
  it("classifies stock", () => {
    expect(stockState(0)).toBe("out-of-stock");
    expect(stockState(3, 3)).toBe("low-stock");
    expect(stockState(9, 3)).toBe("in-stock");
  });

  it("shows one badge, bestseller first", () => {
    expect(
      deriveBadge({ bestseller: true, compareAtPrice: 9000, price: 8000 }),
    ).toBe("bestseller");
    expect(deriveBadge({ compareAtPrice: 9000, price: 8000 })).toBe("sale");
    expect(deriveBadge({ newArrival: true })).toBe("new");
    expect(deriveBadge({ featured: true })).toBe("selected");
    expect(deriveBadge({})).toBeNull();
  });

  it("computes the discount percentage", () => {
    expect(discountPercent(38500, 45000)).toBe(14);
    expect(discountPercent(38500, null)).toBe(0);
    expect(discountPercent(38500, 30000)).toBe(0);
  });
});

describe("order lifecycle", () => {
  it("allows only forward or terminal transitions", () => {
    expect(canTransition("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransition("PENDING", "DELIVERED")).toBe(false);
    expect(canTransition("DELIVERED", "PENDING")).toBe(false);
    expect(nextStatuses("CANCELLED")).toEqual([]);
  });

  it("builds a dated order number", () =>
    expect(orderNumber(new Date("2026-09-19T10:00:00Z"), "ABC123")).toBe(
      "MA-20260919-ABC123",
    ));
});

describe("authoring and recommendations", () => {
  it("creates Arabic-safe slugs", () =>
    expect(slugifyArabic("نقاب ملكي لافندر")).toBe("نقاب-ملكي-لافندر"));

  it("ranks same category, then shared colour, then bestsellers", () => {
    const ranked = rankRecommendations(
      [
        { id: "a", categoryId: "other", bestseller: true },
        { id: "b", categoryId: "same", colorIds: ["plum"] },
        { id: "c", categoryId: "same" },
        { id: "self", categoryId: "same" },
      ],
      { id: "self", categoryId: "same", colorIds: ["plum"] },
    );
    expect(ranked.map((item) => item.id)).toEqual(["b", "c", "a"]);
  });
});

describe("merchandisingOrder", () => {
  const pieces = [
    { id: "scarf", position: 8, publishedAt: "2026-12-11" },
    { id: "malaysian", position: 1, publishedAt: "2026-12-01" },
    { id: "unranked-new", position: 0, publishedAt: "2026-12-12" },
    { id: "unranked-old", position: 0, publishedAt: "2026-11-01" },
    { id: "french", position: 2, publishedAt: "2026-12-02" },
  ];

  it("follows the owner's rank, then unranked pieces newest first", () => {
    expect(merchandisingOrder(pieces).map((p) => p.id)).toEqual([
      "malaysian",
      "french",
      "scarf",
      "unranked-new",
      "unranked-old",
    ]);
  });

  it("ignores sales until the store has enough orders", () => {
    const unitsSold = new Map([["scarf", 3]]);
    expect(merchandisingOrder(pieces, { unitsSold, orders: SALES_ORDER_MIN_ORDERS - 1 })[0]?.id).toBe("malaysian");
  });

  it("lets real sales lead once there are enough orders, the rank breaking ties", () => {
    const unitsSold = new Map([["scarf", 4], ["french", 4], ["unranked-old", 1]]);
    expect(merchandisingOrder(pieces, { unitsSold, orders: SALES_ORDER_MIN_ORDERS }).map((p) => p.id)).toEqual([
      "french",
      "scarf",
      "unranked-old",
      "malaysian",
      "unranked-new",
    ]);
  });
});
