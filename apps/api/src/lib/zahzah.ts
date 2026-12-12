import type { FastifyBaseLogger } from "fastify";
import { prisma } from "@amira/database";

/**
 * New-order notification for the marketing system "Zahzah" (owner, 2026-12-11). Off unless
 * ZAHZAH_ORDER_WEBHOOK_URL is set. It runs after the order is committed and the customer already has
 * her answer: it never fails, blocks or slows the checkout. Each attempt waits at most 5 seconds; a
 * failed one is retried up to 3 times with a growing pause, and every failure is logged.
 */

export type OrderCreatedPayload = {
  event: "order.created";
  project: "dar-al-amira";
  orderNumber: string;
  createdAt: string;
  customer: {
    name: string;
    phone: string;
    governorate: string | null;
    city: string | null;
    address: string | null;
  };
  items: Array<{
    name: string;
    slug: string;
    color: string | null;
    size: string | null;
    quantity: number;
    unitPriceEgp: number;
    lineTotalEgp: number;
  }>;
  subtotalEgp: number;
  shippingEgp: number;
  discountEgp: number;
  totalEgp: number;
  paymentMethod: string;
  notes: string | null;
  adminUrl: string;
};

/** The order as it is stored, with each line's product slug. */
export type OrderForNotification = {
  number: string;
  createdAt: Date;
  customerName: string;
  phone: string;
  governorate: string | null;
  area: string | null;
  addressLine: string | null;
  landmark: string | null;
  customerNotes: string | null;
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  paymentMethod: string;
  items: Array<{
    nameSnapshot: string;
    variantSnapshot: unknown;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    product: { slug: string } | null;
  }>;
};

/** Piasters (how money is stored) -> Egyptian pounds as a number. */
const egp = (piasters: number) => Math.round(piasters) / 100;
const text = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);

/** Where the order opens in the admin: its orders page, searched to that order number. */
export const adminOrderUrl = (adminBase: string, orderNumber: string) =>
  `${adminBase.replace(/\/+$/, "")}/orders?q=${encodeURIComponent(orderNumber)}`;

export function buildOrderCreatedPayload(order: OrderForNotification, adminBase: string): OrderCreatedPayload {
  const address = text(order.addressLine);
  const landmark = text(order.landmark);
  return {
    event: "order.created",
    project: "dar-al-amira",
    orderNumber: order.number,
    createdAt: order.createdAt.toISOString(),
    customer: {
      name: order.customerName,
      phone: order.phone,
      governorate: text(order.governorate),
      city: text(order.area),
      address: address && landmark ? `${address} (${landmark})` : (address ?? landmark),
    },
    items: order.items.map((item) => {
      const variant = (item.variantSnapshot ?? {}) as { colorNameAr?: unknown; size?: unknown };
      return {
        name: item.nameSnapshot,
        slug: item.product?.slug ?? "",
        color: typeof variant.colorNameAr === "string" && variant.colorNameAr ? variant.colorNameAr : null,
        size: typeof variant.size === "string" && variant.size ? variant.size : null,
        quantity: item.quantity,
        unitPriceEgp: egp(item.unitPrice),
        lineTotalEgp: egp(item.lineTotal),
      };
    }),
    subtotalEgp: egp(order.subtotal),
    shippingEgp: egp(order.shipping),
    discountEgp: egp(order.discount),
    totalEgp: egp(order.total),
    paymentMethod: order.paymentMethod,
    notes: text(order.customerNotes),
    adminUrl: adminOrderUrl(adminBase, order.number),
  };
}

type Options = {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  /** Pause before retry n (1-based), in ms. */
  backoff?: (retry: number) => number;
  timeoutMs?: number;
};

const RETRIES = 3;

/** Sends one payload; true when Zahzah accepted it. Never throws. */
export async function sendOrderCreated(
  payload: OrderCreatedPayload,
  log: Pick<FastifyBaseLogger, "warn" | "error" | "info">,
  { env = process.env, fetchImpl = fetch, backoff = (retry) => 1000 * 2 ** (retry - 1), timeoutMs = 5000 }: Options = {},
): Promise<boolean> {
  const url = env.ZAHZAH_ORDER_WEBHOOK_URL?.trim();
  if (!url) return false;
  const headers: Record<string, string> = { "content-type": "application/json" };
  const secret = env.ZAHZAH_ORDER_WEBHOOK_SECRET?.trim();
  if (secret) headers.authorization = `Bearer ${secret}`;
  const body = JSON.stringify(payload);

  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, backoff(attempt)));
    try {
      const response = await fetchImpl(url, { method: "POST", headers, body, signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) return true;
      log.warn({ orderNumber: payload.orderNumber, status: response.status, attempt: attempt + 1 }, "zahzah_order_webhook_rejected");
      // A refusal that another try cannot fix (a wrong secret or address) is not retried.
      if (response.status < 500 && response.status !== 408 && response.status !== 429) break;
    } catch (error) {
      log.warn(
        { orderNumber: payload.orderNumber, attempt: attempt + 1, err: error instanceof Error ? error.message : String(error) },
        "zahzah_order_webhook_failed",
      );
    }
  }
  log.error({ orderNumber: payload.orderNumber }, "zahzah_order_webhook_gave_up");
  return false;
}

/**
 * Fire and forget, called after the order is committed: reads the order back (with each line's
 * product slug) and posts it. Returns at once; nothing it does can reach the customer.
 */
export function notifyOrderCreated(orderId: string, log: Pick<FastifyBaseLogger, "warn" | "error" | "info">) {
  if (!process.env.ZAHZAH_ORDER_WEBHOOK_URL?.trim()) return;
  void (async () => {
    try {
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        include: { items: { include: { product: { select: { slug: true } } } } },
      });
      if (!order) return;
      const payload = buildOrderCreatedPayload(order, process.env.ADMIN_URL ?? "http://localhost:3001");
      await sendOrderCreated(payload, log);
    } catch (error) {
      log.error({ orderId, err: error instanceof Error ? error.message : String(error) }, "zahzah_order_webhook_failed");
    }
  })();
}
