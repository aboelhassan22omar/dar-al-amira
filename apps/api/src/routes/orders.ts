import { MAX_PROOF_BYTES, PROOF_TYPES, saveProof } from "../lib/payment-proof.js";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { nextStatuses } from "@amira/commerce";
import { prisma } from "@amira/database";
import { orderLookupSchema } from "@amira/validation";
import { notFound } from "../lib/errors.js";
import { readSettings } from "../lib/settings.js";

/** The live Vodafone Cash number or InstaPay address for a transfer still owed. */
async function transferDestination(method: string): Promise<string | null> {
  const { payment } = await readSettings();
  if (method === "vodafone_cash") return payment.vodafoneCash.number || null;
  if (method === "instapay") return payment.instapay.address || null;
  return null;
}

export async function registerOrderRoutes(app: FastifyInstance) {
  // Raw image bodies for the transfer screenshot (the default parser only reads JSON).
  app.addContentTypeParser(PROOF_TYPES, { parseAs: "buffer", bodyLimit: MAX_PROOF_BYTES }, (_request, body, done) =>
    done(null, body),
  );

  /**
   * The customer's transfer screenshot (Vodafone Cash or InstaPay). Order number and phone must
   * match, as for tracking; a paid or cash-on-delivery order takes no screenshot.
   */
  app.post(
    "/v1/orders/payment-proof",
    { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } },
    async (request, reply) => {
      const query = z
        .object({ number: z.string().trim().min(6).max(40), phone: z.string().trim().min(8).max(20) })
        .parse(request.query);
      const order = await prisma.order.findFirst({
        where: { number: query.number.toUpperCase(), phone: query.phone },
        select: { id: true, paymentMethod: true, paymentStatus: true, status: true },
      });
      if (!order) return reply.status(404).send({ error: "مش لاقيين الطلب ده. راجعي رقم الطلب والموبايل.", code: "ORDER_NOT_FOUND" });
      if (order.paymentMethod === "cod")
        return reply.status(400).send({ error: "الطلب ده الدفع فيه عند الاستلام.", code: "NO_PROOF_NEEDED" });
      if (order.paymentStatus === "PAID")
        return reply.status(400).send({ error: "الطلب ده اتأكد دفعه خلاص.", code: "ALREADY_PAID" });
      if (order.status === "CANCELLED" || order.status === "RETURNED")
        return reply.status(400).send({ error: "الطلب ده اتلغى. ابعتيلنا على واتساب لو محتاجة حاجة.", code: "ORDER_CLOSED" });
      const body = request.body;
      const stored = Buffer.isBuffer(body)
        ? await saveProof(order.id, String(request.headers["content-type"] ?? "").split(";")[0] ?? "", body)
        : null;
      if (!stored)
        return reply.status(415).send({ error: "ارفعي صورة الشاشة JPG أو PNG أو WebP.", code: "BAD_IMAGE" });
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentProofPath: stored, paymentProofAt: new Date(), paymentStatus: "PENDING" },
      });
      // A payment note keeps the order's own status, so her timeline never steps backwards.
      await prisma.orderStatusHistory.create({
        data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, note: "العميلة رفعت صورة التحويل" },
      }).catch(() => undefined);
      return reply.status(201).send({ uploaded: true });
    },
  );

  /**
   * Guest order tracking. Both the order number and the phone must match, so an
   * order number on its own does not expose an address.
   */
  app.post(
    "/v1/orders/lookup",
    { config: { rateLimit: { max: 20, timeWindow: "5 minutes" } } },
    async (request) => {
      const input = orderLookupSchema.parse(request.body);
      const order = await prisma.order.findFirst({
        where: {
          number: input.number.toUpperCase(),
          phone: input.phone,
        },
        include: {
          items: true,
          history: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!order)
        throw notFound("لم نجد طلبًا بهذا الرقم والهاتف", "ORDER_NOT_FOUND");

      return {
        number: order.number,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        placedAt: order.createdAt.toISOString(),
        governorate: order.governorate,
        area: order.area,
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        shippingDiscount: order.shippingDiscount,
        paymentFee: order.paymentFee,
        total: order.total,
        // Shown only while a transfer is still owed, from the live settings.
        transferTo:
          order.paymentMethod !== "cod" && order.paymentStatus !== "PAID" && order.status !== "CANCELLED"
            ? await transferDestination(order.paymentMethod)
            : null,
        hasPaymentProof: Boolean(order.paymentProofPath),
        upcoming: nextStatuses(order.status),
        items: order.items.map((item) => ({
          nameSnapshot: item.nameSnapshot,
          skuSnapshot: item.skuSnapshot,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          variantSnapshot: item.variantSnapshot,
        })),
        // Payment notes keep the status as it was; they are not steps of the delivery.
        history: order.history.filter((entry) => entry.fromStatus !== entry.toStatus).map((entry) => ({
          toStatus: entry.toStatus,
          note: entry.note,
          createdAt: entry.createdAt.toISOString(),
        })),
      };
    },
  );
}
