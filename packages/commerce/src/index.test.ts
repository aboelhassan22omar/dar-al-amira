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
  shippingOfferRate,
  shippingTierProgress,
  type ShippingConfig,
} from "./index";
// The store's real shipping defaults (the same values the 202612130001 migration writes on production).
import storeDefaults from "../../database/prisma/default-settings.json";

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

describe("the store's shipping prices and offer (owner's table, 2026-12-13)", () => {
  const store = storeDefaults.shipping as ShippingConfig;
  // [governorate, city or "", price in EGP before the 10 EGP offer]
  const table: Array<[string, string, number]> = [
    ["القاهرة", "", 75], ["القاهرة", "مدينة نصر", 75], ["الجيزة", "", 75], ["الجيزة", "الدقي", 75],
    ["القاهرة", "مدينتي", 80], ["القاهرة", "العبور", 80], ["القاهرة", "الشروق", 80],
    ["القاهرة", "مدينة بدر", 80], ["القاهرة", "مدينة المستقبل", 80],
    ["الجيزة", "الحوامدية", 80], ["الجيزة", "البدرشين", 80],
    ...["الإسكندرية", "الإسماعيلية", "بورسعيد", "السويس", "القليوبية", "المنوفية", "الغربية", "الشرقية",
      "الدقهلية", "كفر الشيخ", "دمياط", "البحيرة"].map((g): [string, string, number] => [g, "", 80]),
    ...["الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج"].map((g): [string, string, number] => [g, "", 115]),
    ...["قنا", "الأقصر", "أسوان", "الوادي الجديد", "البحر الأحمر"].map((g): [string, string, number] => [g, "", 155]),
    ["مطروح", "مرسى مطروح", 155], ["مطروح", "الساحل الشمالي", 155],
    ["جنوب سيناء", "", 185], ["جنوب سيناء", "شرم الشيخ", 185], ["جنوب سيناء", "دهب", 185], ["جنوب سيناء", "طور سيناء", 185],
  ];

  it("prices every governorate and city as in the owner's table, 10 EGP off", () => {
    for (const [governorate, area, egp] of table)
      expect(
        quoteShipping(store, 50000, area ? { governorate, area } : { governorate }),
        `${governorate} ${area}`,
      ).toMatchObject({ originalRate: egp * 100, rate: (egp - 10) * 100, offerDiscount: 1000, free: false });
  });

  it("finds a city however it is spelled (العبور typed as العبور ، مدينتى…)", () => {
    expect(quoteShipping(store, 0, { governorate: "القاهره", area: " مدينتى " }).originalRate).toBe(8000);
  });

  it("has no price for places outside the table: شمال سيناء, the rest of مطروح", () => {
    expect(resolveShippingZone(store, { governorate: "شمال سيناء" })).toBeNull();
    expect(resolveShippingZone(store, { governorate: "مطروح" })).toBeNull();
    expect(resolveShippingZone(store, { governorate: "مطروح", area: "سيوة" })).toBeNull();
  });

  it("totals with the offer price, not the struck-through one", () => {
    const quote = quoteShipping(store, 90000, { governorate: "القاهرة" });
    expect(calculatePricing([{ unitPrice: 45000, quantity: 2 }], quote.rate)).toEqual({
      subtotal: 90000,
      discount: 0,
      shipping: 6500,
      total: 96500,
    });
    const sharm = quoteShipping(store, 30000, { governorate: "جنوب سيناء", area: "شرم الشيخ" });
    expect(calculatePricing([{ unitPrice: 30000, quantity: 1 }], sharm.rate).total).toBe(30000 + 17500);
  });

  it("never takes the offer below zero, and no offer means the full price", () => {
    expect(shippingOfferRate(500, 1000)).toBe(0);
    expect(quoteShipping({ ...store, discount: 0 }, 1000, { governorate: "قنا" })).toMatchObject({
      rate: 15500,
      originalRate: 15500,
      offerDiscount: 0,
    });
  });
});

describe("order-value shipping tiers (owner, 2026-12-13)", () => {
  const store = storeDefaults.shipping as ShippingConfig;
  const at = (egp: number, governorate: string, area?: string) =>
    quoteShipping(store, egp * 100, area ? { governorate, area } : { governorate });

  it("999 EGP: only the 10 EGP offer", () =>
    expect(at(999, "الإسكندرية")).toMatchObject({ originalRate: 8000, rate: 7000, offerPercent: null, free: false }));

  it("1000 and 1999 EGP: 50% off the zone price, not off the offer price", () => {
    expect(at(1000, "الإسكندرية")).toMatchObject({ originalRate: 8000, rate: 4000, offerDiscount: 4000, offerPercent: 50 });
    expect(at(1999, "الإسكندرية")).toMatchObject({ rate: 4000, offerPercent: 50 });
  });

  it("2000 EGP: shipping is free", () =>
    expect(at(2000, "الإسكندرية")).toMatchObject({ rate: 0, offerDiscount: 8000, offerPercent: 100, free: true }));

  it("per zone", () => {
    expect(at(1200, "القاهرة").rate).toBe(3700); // 37.50, down to a whole pound
    expect(at(1200, "القاهرة", "مدينتي").rate).toBe(4000);
    expect(at(1500, "أسيوط").rate).toBe(5700);
    expect(at(1000, "أسوان").rate).toBe(7700);
    expect(at(1999, "جنوب سيناء", "دهب").rate).toBe(9200);
    expect(at(2500, "جنوب سيناء", "شرم الشيخ").rate).toBe(0);
    expect(at(500, "جنوب سيناء").rate).toBe(17500);
  });

  it("always charges the lowest: a tier that saves less than the offer loses", () => {
    const tiny = { ...store, tiers: [{ minSubtotal: 0, percent: 5 }] };
    expect(quoteShipping(tiny, 100, { governorate: "القاهرة" })).toMatchObject({ rate: 6500, offerPercent: null });
  });

  it("totals use the tier price", () => {
    const quote = at(1000, "القاهرة");
    expect(calculatePricing([{ unitPrice: 50000, quantity: 2 }], quote.rate).total).toBe(100000 + 3700);
  });

  it("tells the bag how far the next tier is, without any shipping price", () => {
    expect(shippingTierProgress(77000, store.tiers)).toEqual({
      current: null,
      next: { minSubtotal: 100000, percent: 50, remaining: 23000 },
    });
    expect(shippingTierProgress(150000, store.tiers)).toEqual({
      current: { minSubtotal: 100000, percent: 50 },
      next: { minSubtotal: 200000, percent: 100, remaining: 50000 },
    });
    expect(shippingTierProgress(200000, store.tiers)).toEqual({ current: { minSubtotal: 200000, percent: 100 }, next: null });
    expect(shippingTierProgress(200000, [])).toEqual({ current: null, next: null });
  });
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
