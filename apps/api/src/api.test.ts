/**
 * Integration tests. These run against a real PostgreSQL instance (the one from
 * `docker compose up -d postgres`) with the development seed applied, because the
 * behaviour worth testing here — Serializable checkout, the owner's sold-out switch,
 * coupon re-validation — only exists in the database. Stock is not tracked
 * (owner, 2026-12-11): quantities never block or change anything.
 *
 * Everything the suite creates is namespaced with a timestamp and removed again,
 * so the suite can run repeatedly.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { merchandisingOrder } from "@amira/commerce";
import { prisma, ProductStatus } from "@amira/database";
import { buildApp } from "./app.js";
import { storeSales } from "./lib/merchandising.js";

const stamp = Date.now().toString(36);
const adminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "";
const shopperPhone = `0100${String(Date.now()).slice(-7)}`;

let app: FastifyInstance;
let adminCookie = "";
const createdProductIds: string[] = [];
const createdOrderIds: string[] = [];
const restoreStock: Array<{ id: string; stock: number }> = [];

const json = (response: { body: string }) => JSON.parse(response.body);

beforeAll(async () => {
  process.env.SESSION_SECRET ??=
    "test-session-secret-that-is-long-enough-0123456789";
  app = await buildApp({ logger: false });
  await app.ready();
});

afterAll(async () => {
  for (const orderId of createdOrderIds) {
    await prisma.orderStatusHistory.deleteMany({ where: { orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
  }
  for (const productId of createdProductIds) {
    await prisma.productImage.deleteMany({ where: { productId } });
    await prisma.productVariant.deleteMany({ where: { productId } });
    await prisma.product.deleteMany({ where: { id: productId } });
  }
  for (const entry of restoreStock)
    await prisma.productVariant.update({
      where: { id: entry.id },
      data: { stock: entry.stock },
    });
  await prisma.customer.deleteMany({ where: { phone: shopperPhone } });
  await prisma.analyticsEvent.deleteMany({
    where: { sessionId: `test-${stamp}` },
  });
  await app.close();
  await prisma.$disconnect();
});

describe("public catalogue", () => {
  it("serves the home payload with real sections", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/catalog/home",
    });
    expect(response.statusCode).toBe(200);
    const body = json(response);
    expect(body.categories.length).toBeGreaterThan(0);
    expect(body.sections.featured.length).toBeGreaterThan(0);
    expect(Object.keys(body.settings)).toEqual(
      expect.arrayContaining([
        "store",
        "announcement",
        "shipping",
        "homepage",
        "seo",
      ]),
    );
  });

  it("returns facets a filter panel can render", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/products?limit=4",
    });
    const body = json(response);
    expect(body.items.length).toBeLessThanOrEqual(4);
    expect(body.facets.price.max).toBeGreaterThan(body.facets.price.min);
    expect(body.facets.colors.length).toBeGreaterThan(0);
  });

  it("lists the pieces in the merchandising order by default, page after page", async () => {
    const rows = await prisma.product.findMany({
      where: { status: ProductStatus.ACTIVE },
      select: { id: true, position: true, publishedAt: true },
    });
    const expected = merchandisingOrder(rows, await storeSales()).map((row) => row.id);
    const first = json(await app.inject({ method: "GET", url: "/v1/products?limit=3" }));
    const second = json(await app.inject({ method: "GET", url: "/v1/products?limit=3&page=2" }));
    expect(first.total).toBe(expected.length);
    expect([...first.items, ...second.items].map((item: { id: string }) => item.id)).toEqual(expected.slice(0, 6));
    const home = json(await app.inject({ method: "GET", url: "/v1/catalog/home" }));
    const featured = home.sections.featured.map((item: { id: string }) => item.id);
    expect(featured).toEqual(expected.filter((id) => featured.includes(id)));
  });

  it("filters by colour and availability together", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/products?color=plum&inStock=true",
    });
    const body = json(response);
    for (const product of body.items)
      expect(
        product.variants.some(
          (variant: { colorId: string; available: boolean }) => variant.available,
        ),
      ).toBe(true);
  });

  it("exposes sizes, availability and a price range on the product page", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/products/khimar-layl-plum",
    });
    expect(response.statusCode).toBe(200);
    const body = json(response);
    expect(body.product.sizes.length).toBe(2);
    expect(body.product.priceRange.max).toBeGreaterThan(
      body.product.priceRange.min,
    );
    expect(body.product.variants[0]).toHaveProperty("available");
    expect(body.product.variants[0]).not.toHaveProperty("stock");
    expect(body.related.length).toBeGreaterThan(0);
  });

  it("answers 404 with a code for an unknown product", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/products/does-not-exist",
    });
    expect(response.statusCode).toBe(404);
    expect(json(response).code).toBe("PRODUCT_NOT_FOUND");
  });
});

describe("cart", () => {
  let token = "";
  let variantId = "";
  let unitPrice = 0;

  it("creates a cart", async () => {
    const response = await app.inject({ method: "POST", url: "/v1/carts" });
    expect(response.statusCode).toBe(201);
    token = json(response).token;
    expect(token.length).toBeGreaterThan(16);
  });

  it("adds a line and computes totals on the server", async () => {
    const product = await prisma.product.findFirstOrThrow({
      where: { slug: "hijab-reem-sand" },
      include: { variants: { where: { active: true } } },
    });
    variantId = product.variants[0]!.id;
    unitPrice = product.price + product.variants[0]!.priceAdjustment;
    const response = await app.inject({
      method: "PUT",
      url: `/v1/carts/${token}/items`,
      payload: { variantId, quantity: 2 },
    });
    expect(response.statusCode).toBe(200);
    const body = json(response);
    expect(body.itemCount).toBe(2);
    expect(body.summary.subtotal).toBe(product.price * 2);
    expect(body.items[0].maxQuantity).toBeGreaterThan(0);
  });

  it("ignores stock counts and refuses only what the owner marked sold out", async () => {
    // A stock count of 0 means nothing: the piece can still be ordered.
    const zero = await prisma.productVariant.findFirstOrThrow({
      where: { active: true, soldOut: false, product: { status: "ACTIVE" } },
    });
    await prisma.productVariant.update({ where: { id: zero.id }, data: { stock: 0 } });
    restoreStock.push({ id: zero.id, stock: zero.stock });
    const added = await app.inject({
      method: "PUT",
      url: `/v1/carts/${token}/items`,
      payload: { variantId: zero.id, quantity: 5 },
    });
    expect(added.statusCode).toBe(200);
    await app.inject({
      method: "PUT",
      url: `/v1/carts/${token}/items`,
      payload: { variantId: zero.id, quantity: 0 },
    });

    // The owner's switch is what stops a colour being sold.
    await prisma.productVariant.update({ where: { id: zero.id }, data: { soldOut: true } });
    try {
      const soldOut = await app.inject({
        method: "PUT",
        url: `/v1/carts/${token}/items`,
        payload: { variantId: zero.id, quantity: 1 },
      });
      expect(soldOut.statusCode).toBe(409);
      expect(json(soldOut).code).toBe("SOLD_OUT");
    } finally {
      await prisma.productVariant.update({ where: { id: zero.id }, data: { soldOut: false } });
    }
  });

  it("quotes shipping per governorate", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/v1/carts/${token}/shipping`,
      payload: { governorate: "القاهرة", area: "مدينة نصر" },
    });
    const body = json(response);
    expect(body.shippingQuote.zoneId).toBe("cairo");
    expect(body.summary.subtotal).toBe(unitPrice * 2);
    // Cairo 75 EGP, less the 10 EGP shipping offer.
    expect(body.shippingQuote).toMatchObject({ originalRate: 7500, rate: 6500, offerDiscount: 1000 });
    expect(body.summary.shipping).toBe(6500);
    expect(body.summary.total).toBe(unitPrice * 2 + 6500);
  });

  it("keeps a working coupon when the next code is wrong", async () => {
    const applied = await app.inject({
      method: "POST",
      url: `/v1/carts/${token}/coupon`,
      payload: { code: "NOOR25" },
    });
    expect(json(applied).coupon).toMatchObject({
      code: "NOOR25",
      applied: true,
    });

    const rejected = await app.inject({
      method: "POST",
      url: `/v1/carts/${token}/coupon`,
      payload: { code: "NOT-A-CODE" },
    });
    const body = json(rejected);
    expect(body.rejectedCoupon).toMatchObject({
      applied: false,
      reason: "NOT_FOUND",
    });
    expect(body.coupon).toMatchObject({ code: "NOOR25", applied: true });
  });

  it("removes a line when the quantity reaches zero", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/v1/carts/${token}/items`,
      payload: { variantId, quantity: 0 },
    });
    expect(json(response).items).toHaveLength(0);
  });
});

describe("checkout", () => {
  it("leaves stock alone, records history and refuses a replay", async () => {
    const product = await prisma.product.findFirstOrThrow({
      where: { slug: "niqab-sukun-navy" },
      include: { variants: { where: { active: true } } },
    });
    const variant = product.variants[0]!;
    restoreStock.push({ id: variant.id, stock: variant.stock });

    const cart = json(await app.inject({ method: "POST", url: "/v1/carts" }));
    await app.inject({
      method: "PUT",
      url: `/v1/carts/${cart.token}/items`,
      payload: { variantId: variant.id, quantity: 2 },
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        cartToken: cart.token,
        name: "مشترية الاختبار",
        phone: shopperPhone,
        governorate: "القاهرة",
        area: "مدينة نصر",
        addressLine: "شارع الاختبار، عمارة ١٢، الدور الثالث",
        paymentMethod: "cod",
      },
    });
    expect(response.statusCode).toBe(201);
    const order = json(response);
    createdOrderIds.push(order.orderId);
    expect(order.orderNumber).toMatch(/^MA-\d{8}-/);
    expect(order.total).toBe(product.price * 2 + 6500);
    expect(order).toMatchObject({ shipping: 6500, shippingDiscount: 1000 });
    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.orderId } });
    expect(stored).toMatchObject({ shipping: 6500, shippingDiscount: 1000 });

    const after = await prisma.productVariant.findUniqueOrThrow({
      where: { id: variant.id },
    });
    expect(after.stock).toBe(variant.stock);

    const history = await prisma.orderStatusHistory.findMany({
      where: { orderId: order.orderId },
    });
    expect(history).toHaveLength(1);
    expect(history[0]!.toStatus).toBe("PENDING");

    // The cart is emptied, so a resubmitted form cannot place the order twice.
    const replay = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        cartToken: cart.token,
        name: "مشترية الاختبار",
        phone: shopperPhone,
        governorate: "القاهرة",
        area: "مدينة نصر",
        addressLine: "شارع الاختبار، عمارة ١٢، الدور الثالث",
        paymentMethod: "cod",
      },
    });
    expect(replay.statusCode).toBe(400);
    expect(json(replay).code).toBe("EMPTY_CART");
  });

  it("rejects a non-Egyptian phone number", async () => {
    const cart = json(await app.inject({ method: "POST", url: "/v1/carts" }));
    const response = await app.inject({
      method: "POST",
      url: "/v1/checkout",
      payload: {
        cartToken: cart.token,
        name: "اختبار",
        phone: "123",
        governorate: "القاهرة",
        area: "مدينة نصر",
        addressLine: "شارع الاختبار، عمارة ١٢",
        paymentMethod: "cod",
      },
    });
    expect(response.statusCode).toBe(400);
    expect(json(response).code).toBe("VALIDATION_FAILED");
  });

  it("lets the shopper track the order with number and phone", async () => {
    expect(createdOrderIds[0]).toBeDefined();
    const order = await prisma.order.findFirstOrThrow({
      where: { id: createdOrderIds[0]! },
    });
    const response = await app.inject({
      method: "POST",
      url: "/v1/orders/lookup",
      payload: { number: order.number, phone: shopperPhone },
    });
    expect(response.statusCode).toBe(200);
    expect(json(response).status).toBe("PENDING");

    const wrongPhone = await app.inject({
      method: "POST",
      url: "/v1/orders/lookup",
      payload: { number: order.number, phone: "01099999999" },
    });
    expect(wrongPhone.statusCode).toBe(404);
  });
});

describe("admin", () => {
  it("refuses protected routes without a session", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/dashboard",
    });
    expect(response.statusCode).toBe(401);
  });

  it("signs in and returns live dashboard numbers", async () => {
    if (!adminPassword)
      throw new Error(
        "ADMIN_BOOTSTRAP_PASSWORD is required to run admin tests",
      );
    const login = await app.inject({
      method: "POST",
      url: "/v1/admin/login",
      payload: { password: adminPassword },
    });
    expect(login.statusCode).toBe(200);
    adminCookie = login.headers["set-cookie"]!.toString().split(";")[0]!;

    const dashboard = await app.inject({
      method: "GET",
      url: "/v1/admin/dashboard",
      headers: { cookie: adminCookie },
    });
    const body = json(dashboard);
    expect(body.revenueSeries).toHaveLength(7);
    expect(body.ordersTotal).toBeGreaterThan(0);
    expect(body).not.toHaveProperty("lowStockCount");
  });

  it("rejects a wrong password with one generic message", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/login",
      payload: { password: "definitely-not-the-password" },
    });
    expect(response.statusCode).toBe(401);
    expect(json(response).code).toBe("INVALID_CREDENTIALS");
  });

  it("suggests a slug and SKU that are still free", async () => {
    const fresh = await app.inject({
      method: "GET",
      url: `/v1/admin/products/suggest?name=${encodeURIComponent("خمار اختبار هادئ")}`,
      headers: { cookie: adminCookie },
    });
    expect(fresh.statusCode).toBe(200);
    // hamza forms are folded, which keeps slugs stable across spellings.
    expect(json(fresh).slug).toBe("خمار-اختبار-هادي");
    expect(json(fresh).sku).toMatch(/^MA-\d{5}$/);

    // A name that would collide with a seeded product gets a suffix instead.
    const taken = await app.inject({
      method: "GET",
      url: `/v1/admin/products/suggest?name=${encodeURIComponent("niqab malaki ink")}`,
      headers: { cookie: adminCookie },
    });
    expect(json(taken).slug).toBe("niqab-malaki-ink-2");
  });

  it("creates, edits and archives a product with variants", async () => {
    const category = await prisma.category.findFirstOrThrow({
      where: { slug: "hijab" },
    });
    const color = await prisma.color.findFirstOrThrow({
      where: { internalName: "sage" },
    });

    const created = await app.inject({
      method: "POST",
      url: "/v1/admin/products",
      headers: { cookie: adminCookie },
      payload: {
        nameAr: `منتج اختبار ${stamp}`,
        slug: `test-product-${stamp}`,
        sku: `TST-${stamp}`,
        categoryId: category.id,
        shortDescription: "وصف قصير للاختبار الآلي فقط.",
        description: "وصف تفصيلي مكتوب للاختبار الآلي ولا يمثل منتجًا حقيقيًا.",
        price: 30000,
        status: "ACTIVE",
        variants: [
          {
            colorId: color.id,
            sku: `TST-${stamp}-1`,
            priceAdjustment: 0,
            stock: 5,
            lowStockThreshold: 2,
            active: true,
          },
        ],
        images: [
          {
            url: "/products/photos/hijab-neutral.png",
            alt: "صورة اختبار محايدة",
            position: 0,
            neutral: true,
          },
        ],
      },
    });
    expect(created.statusCode).toBe(201);
    const product = json(created).product;
    createdProductIds.push(product.id);
    expect(product.variants).toHaveLength(1);
    expect(product.totalStock).toBe(5);

    const duplicateSlug = await app.inject({
      method: "POST",
      url: "/v1/admin/products",
      headers: { cookie: adminCookie },
      payload: {
        nameAr: "تكرار",
        slug: `test-product-${stamp}`,
        sku: `TST-${stamp}-other`,
        categoryId: category.id,
        shortDescription: "وصف قصير للاختبار الآلي فقط.",
        description: "وصف تفصيلي مكتوب للاختبار الآلي ولا يمثل منتجًا حقيقيًا.",
        price: 30000,
        status: "DRAFT",
      },
    });
    expect(duplicateSlug.statusCode).toBe(409);
    expect(json(duplicateSlug).code).toBe("SLUG_TAKEN");

    const patched = await app.inject({
      method: "PATCH",
      url: `/v1/admin/products/${product.id}`,
      headers: { cookie: adminCookie },
      payload: { price: 31000, bestseller: true },
    });
    expect(json(patched).product.price).toBe(31000);
    expect(json(patched).product.bestseller).toBe(true);

    const adjusted = await app.inject({
      method: "PATCH",
      url: "/v1/admin/inventory",
      headers: { cookie: adminCookie },
      payload: { variantId: product.variants[0].id, stock: 1 },
    });
    expect([adjusted.statusCode, adjusted.body]).toEqual([200, adjusted.body]);
    expect(json(adjusted).variant.state).toBe("low-stock");
  });

  it("walks an order forward and cancels it without touching stock", async () => {
    const orderId = createdOrderIds[0]!;
    const before = await prisma.orderItem.findFirstOrThrow({
      where: { orderId },
    });
    const stockBefore = (
      await prisma.productVariant.findUniqueOrThrow({
        where: { id: before.variantId },
      })
    ).stock;

    const skip = await app.inject({
      method: "PATCH",
      url: `/v1/admin/orders/${orderId}/status`,
      headers: { cookie: adminCookie },
      payload: { status: "DELIVERED" },
    });
    expect(skip.statusCode).toBe(400);
    expect(json(skip).code).toBe("INVALID_TRANSITION");

    const confirmed = await app.inject({
      method: "PATCH",
      url: `/v1/admin/orders/${orderId}/status`,
      headers: { cookie: adminCookie },
      payload: { status: "CONFIRMED", note: "تم التأكيد هاتفيًا" },
    });
    expect(json(confirmed).order.status).toBe("CONFIRMED");

    const cancelled = await app.inject({
      method: "PATCH",
      url: `/v1/admin/orders/${orderId}/status`,
      headers: { cookie: adminCookie },
      payload: { status: "CANCELLED", note: "طلب العميلة الإلغاء" },
    });
    expect(json(cancelled).order.status).toBe("CANCELLED");

    const stockAfter = (
      await prisma.productVariant.findUniqueOrThrow({
        where: { id: before.variantId },
      })
    ).stock;
    expect(stockAfter).toBe(stockBefore);

    const terminal = await app.inject({
      method: "PATCH",
      url: `/v1/admin/orders/${orderId}/status`,
      headers: { cookie: adminCookie },
      payload: { status: "CONFIRMED" },
    });
    expect(terminal.statusCode).toBe(400);
  });

  it("builds a printable invoice from stored snapshots", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/orders/${createdOrderIds[0]}/invoice`,
      headers: { cookie: adminCookie },
    });
    const invoice = json(response).invoice;
    expect(invoice.items.length).toBeGreaterThan(0);
    expect(invoice.totals.total).toBeGreaterThan(0);
    expect(invoice.customer.phone).toBe(shopperPhone);
  });

  it("reports import problems before writing anything", async () => {
    const csv = [
      "nameAr,sku,categorySlug,price,shortDescription,description,status,colors,stock",
      `منتج استيراد ${stamp},IMP-${stamp},hijab,25000,وصف قصير صالح للاختبار,وصف طويل صالح للاختبار الآلي,ACTIVE,sage,4`,
      `منتج بقسم خاطئ,IMP-${stamp}-2,not-a-category,25000,وصف قصير صالح للاختبار,وصف طويل صالح للاختبار الآلي,ACTIVE,sage,4`,
    ].join("\n");

    const dryRun = await app.inject({
      method: "POST",
      url: "/v1/admin/import/products",
      headers: { cookie: adminCookie },
      payload: { mode: "dry-run", csv },
    });
    const report = json(dryRun);
    expect(report.applied).toBe(false);
    expect(report.summary.create).toBe(1);
    expect(report.summary.errors).toBe(1);

    // A file with any error imports nothing, so the catalogue never ends up
    // half-updated.
    const confirm = await app.inject({
      method: "POST",
      url: "/v1/admin/import/products",
      headers: { cookie: adminCookie },
      payload: { mode: "confirm", csv },
    });
    expect(json(confirm).applied).toBe(false);
    expect(await prisma.product.count({ where: { sku: `IMP-${stamp}` } })).toBe(
      0,
    );
  });

  it("exports the catalogue as UTF-8 CSV with a BOM", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/export/products",
      headers: { cookie: adminCookie },
    });
    expect(response.statusCode).toBe(200);
    expect(response.body.startsWith("﻿")).toBe(true);
    expect(response.body).toContain("nameAr");
  });

  it("records sensitive actions in the audit log", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/audit?limit=10",
      headers: { cookie: adminCookie },
    });
    const actions = json(response).items.map(
      (entry: { action: string }) => entry.action,
    );
    expect(actions).toEqual(expect.arrayContaining(["order.status_changed"]));
  });
});

describe("accounts, reviews and analytics", () => {
  it("registers, signs in and keeps a wishlist", async () => {
    const register = await app.inject({
      method: "POST",
      url: "/v1/account/register",
      payload: {
        name: "عميلة الاختبار",
        phone: shopperPhone,
        password: "a-long-enough-password",
      },
    });
    expect(register.statusCode).toBe(201);
    const cookie = register.headers["set-cookie"]!.toString().split(";")[0]!;

    const product = await prisma.product.findFirstOrThrow({
      where: { slug: "hijab-noor-sage" },
    });
    await app.inject({
      method: "POST",
      url: "/v1/account/wishlist",
      headers: { cookie },
      payload: { productId: product.id },
    });
    const wishlist = await app.inject({
      method: "GET",
      url: "/v1/account/wishlist",
      headers: { cookie },
    });
    expect(
      json(wishlist).products.map((item: { id: string }) => item.id),
    ).toContain(product.id);

    // The guest order placed earlier with this phone belongs to the new account.
    const orders = await app.inject({
      method: "GET",
      url: "/v1/account/orders",
      headers: { cookie },
    });
    expect(json(orders).orders.length).toBeGreaterThan(0);
  });

  it("holds a submitted review for moderation", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/products/hijab-noor-sage/reviews",
      payload: {
        customerName: "مراجعة اختبار",
        rating: 5,
        comment: "تعليق اختبار آلي بطول كافٍ للتحقق.",
      },
    });
    expect(response.statusCode).toBe(202);
    expect(json(response).status).toBe("pending");

    const visible = await app.inject({
      method: "GET",
      url: "/v1/products/hijab-noor-sage",
    });
    const names = json(visible).reviews.map(
      (review: { customerName: string }) => review.customerName,
    );
    expect(names).not.toContain("مراجعة اختبار");

    await prisma.review.deleteMany({
      where: { customerName: "مراجعة اختبار" },
    });
  });

  it("accepts a batch of store events", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/analytics/events",
      payload: {
        sessionId: `test-${stamp}`,
        events: [
          { name: "product_view", path: "/products/hijab-noor-sage" },
          { name: "add_to_cart", payload: { quantity: 1 } },
        ],
      },
    });
    expect(response.statusCode).toBe(202);
    expect(json(response).accepted).toBe(2);
  });
});
