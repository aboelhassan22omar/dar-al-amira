import { describe, expect, it, vi } from "vitest";
import { buildOrderCreatedPayload, sendOrderCreated, type OrderForNotification } from "./zahzah.js";

const order: OrderForNotification = {
  number: "MA-20261211-ABC123",
  createdAt: new Date("2026-12-11T18:30:00.000Z"),
  customerName: "سارة أحمد",
  phone: "01027106957",
  governorate: "القاهرة",
  area: "مدينة نصر",
  addressLine: "شارع عباس العقاد، عمارة ١٢",
  landmark: "جنب البنك",
  customerNotes: "  ",
  subtotal: 98_000,
  // Cairo 75 EGP less the 10 EGP shipping offer: Zahzah gets what she pays, not the struck-through price.
  shipping: 6_500,
  discount: 4_250,
  total: 100_250,
  paymentMethod: "cod",
  items: [
    {
      nameSnapshot: "الخمار الفرنسي المدرج",
      variantSnapshot: { colorId: "c1", colorNameAr: "موف", colorHex: "#41295b", size: "بالنقاب" },
      unitPrice: 55_000,
      quantity: 1,
      lineTotal: 55_000,
      product: { slug: "khimar-french-mudarraj" },
    },
    {
      nameSnapshot: "طرحة ساتان",
      variantSnapshot: { colorId: null, colorNameAr: null, colorHex: null, size: null },
      unitPrice: 21_500,
      quantity: 2,
      lineTotal: 43_000,
      product: { slug: "scarf-satin-trim" },
    },
  ],
};

const silent = { warn: vi.fn(), error: vi.fn(), info: vi.fn() };

describe("Zahzah order.created payload", () => {
  it("follows the contract exactly, with money in pounds", () => {
    expect(buildOrderCreatedPayload(order, "https://admin.example/")).toEqual({
      event: "order.created",
      project: "dar-al-amira",
      orderNumber: "MA-20261211-ABC123",
      createdAt: "2026-12-11T18:30:00.000Z",
      customer: {
        name: "سارة أحمد",
        phone: "01027106957",
        governorate: "القاهرة",
        city: "مدينة نصر",
        address: "شارع عباس العقاد، عمارة ١٢ (جنب البنك)",
      },
      items: [
        {
          name: "الخمار الفرنسي المدرج",
          slug: "khimar-french-mudarraj",
          color: "موف",
          size: "بالنقاب",
          quantity: 1,
          unitPriceEgp: 550,
          lineTotalEgp: 550,
        },
        {
          name: "طرحة ساتان",
          slug: "scarf-satin-trim",
          color: null,
          size: null,
          quantity: 2,
          unitPriceEgp: 215,
          lineTotalEgp: 430,
        },
      ],
      subtotalEgp: 980,
      shippingEgp: 65,
      discountEgp: 42.5,
      totalEgp: 1002.5,
      paymentMethod: "cod",
      notes: null,
      adminUrl: "https://admin.example/orders?q=MA-20261211-ABC123",
    });
  });

  it("keeps empty address parts null", () => {
    const payload = buildOrderCreatedPayload({ ...order, landmark: null, customerNotes: "اتصال قبل التوصيل" }, "https://a.b");
    expect(payload.customer.address).toBe("شارع عباس العقاد، عمارة ١٢");
    expect(payload.notes).toBe("اتصال قبل التوصيل");
  });
});

describe("Zahzah delivery", () => {
  const payload = buildOrderCreatedPayload(order, "https://admin.example");
  const env = { ZAHZAH_ORDER_WEBHOOK_URL: "https://zahzah.example/hook", ZAHZAH_ORDER_WEBHOOK_SECRET: "s3cret" };

  it("does nothing when no address is configured", async () => {
    const fetchImpl = vi.fn();
    expect(await sendOrderCreated(payload, silent, { env: {}, fetchImpl })).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts JSON with the bearer secret", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    expect(await sendOrderCreated(payload, silent, { env, fetchImpl })).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://zahzah.example/hook");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ authorization: "Bearer s3cret", "content-type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual(payload);
  });

  it("retries a failure up to 3 times, then gives up and logs it", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("timeout");
    });
    const log = { warn: vi.fn(), error: vi.fn(), info: vi.fn() };
    expect(await sendOrderCreated(payload, log, { env, fetchImpl, backoff: () => 0 })).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(log.error).toHaveBeenCalledTimes(1);
  });

  it("stops retrying on a refusal another try cannot fix", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 401 }));
    expect(await sendOrderCreated(payload, silent, { env, fetchImpl, backoff: () => 0 })).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("succeeds on a retry after a server error", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await sendOrderCreated(payload, silent, { env, fetchImpl, backoff: () => 0 })).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
