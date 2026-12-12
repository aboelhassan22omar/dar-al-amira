import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { canTransition, nextStatuses } from "@amira/commerce";
import { OrderStatus, prisma, type Prisma } from "@amira/database";
import {
  orderNotesSchema,
  orderQuerySchema,
  orderStatusUpdateSchema,
  paginationSchema,
} from "@amira/validation";
import { recordAudit } from "../lib/audit.js";
import { badRequest, notFound } from "../lib/errors.js";
import { MANAGERS, requireAdmin, requireRole } from "../lib/session.js";

/** Statuses after which nothing more happens to an order. */
const FINISHED: string[] = ["DELIVERED", "CANCELLED", "RETURNED"];
import { readSettings } from "../lib/settings.js";
import { deleteProofs, readProof } from "../lib/payment-proof.js";

const idParam = z.object({ id: z.string().min(1) });

export async function registerAdminOrderRoutes(app: FastifyInstance) {
  app.get("/v1/admin/orders", async (request) => {
    await requireAdmin(request);
    const query = orderQuerySchema.parse(request.query);
    const where: Prisma.OrderWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.from || query.to)
      where.createdAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    if (query.q)
      where.OR = [
        { number: { contains: query.q, mode: "insensitive" } },
        { customerName: { contains: query.q, mode: "insensitive" } },
        { phone: { contains: query.q } },
      ];

    const [items, total, counts] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { items: { select: { quantity: true } } },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.order.count({ where }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

    return {
      items: items.map((order) => ({
        id: order.id,
        number: order.number,
        customerName: order.customerName,
        phone: order.phone,
        governorate: order.governorate,
        area: order.area,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        paymentFee: order.paymentFee,
        hasPaymentProof: Boolean(order.paymentProofPath),
        paymentProofAt: order.paymentProofAt?.toISOString() ?? null,
        total: order.total,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        createdAt: order.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
      counts: Object.fromEntries(
        counts.map((row) => [row.status, row._count._all]),
      ),
    };
  });

  app.get("/v1/admin/orders/:id", async (request) => {
    await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        history: { orderBy: { createdAt: "asc" } },
        customer: {
          select: { id: true, name: true, phone: true, email: true },
        },
      },
    });
    if (!order) throw notFound("الطلب غير موجود", "ORDER_NOT_FOUND");
    return {
      order: {
        ...order,
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        history: order.history.map((entry) => ({
          ...entry,
          createdAt: entry.createdAt.toISOString(),
        })),
      },
      allowedTransitions: nextStatuses(order.status),
    };
  });

  /** The customer's transfer screenshot, for the owner only. */
  app.get("/v1/admin/orders/:id/payment-proof", async (request, reply) => {
    await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const order = await prisma.order.findUnique({ where: { id }, select: { paymentProofPath: true } });
    const proof = order?.paymentProofPath ? await readProof(order.paymentProofPath) : null;
    if (!proof) throw notFound("مفيش صورة تحويل للطلب ده", "PROOF_NOT_FOUND");
    return reply
      .header("content-type", proof.type)
      .header("cache-control", "private, no-store")
      .header("cross-origin-resource-policy", "cross-origin")
      .send(proof.body);
  });

  /** The owner checked the transfer: paid, or not paid (the customer then gets a message from the owner). */
  app.patch("/v1/admin/orders/:id/payment", async (request) => {
    // Only the owner or a manager confirms money.
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = z.object({ paymentStatus: z.enum(["PAID", "FAILED", "PENDING"]) }).parse(request.body);
    const order = await prisma.order.findUnique({ where: { id }, select: { id: true, status: true, paymentStatus: true } });
    if (!order) throw notFound("الطلب غير موجود", "ORDER_NOT_FOUND");
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.order.update({
        where: { id },
        data: { paymentStatus: body.paymentStatus, paymentReviewedAt: new Date() },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: order.status,
          note: body.paymentStatus === "PAID" ? "الدفع اتأكد" : body.paymentStatus === "FAILED" ? "التحويل ماوصلش" : "الدفع رجع قيد المراجعة",
        },
      });
      await recordAudit(request, actor, {
        action: "order.payment_reviewed",
        targetType: "Order",
        targetId: id,
        metadata: { from: order.paymentStatus, to: body.paymentStatus },
      }, tx);
      return result;
    });
    return { order: { id: updated.id, paymentStatus: updated.paymentStatus } };
  });

  app.patch("/v1/admin/orders/:id/status", async (request) => {
    const actor = await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const body = orderStatusUpdateSchema.parse(request.body);

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!order) throw notFound("الطلب غير موجود", "ORDER_NOT_FOUND");
      if (order.status === body.status)
        throw badRequest("الطلب بهذه الحالة بالفعل", "STATUS_UNCHANGED");
      if (!canTransition(order.status, body.status))
        throw badRequest(
          `لا يمكن الانتقال من ${order.status} إلى ${body.status}`,
          "INVALID_TRANSITION",
        );

      const result = await tx.order.update({
        where: { id },
        data: {
          status: body.status,
          ...(body.status === OrderStatus.DELIVERED
            ? { paymentStatus: "PAID" }
            : {}),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: body.status,
          actorId: actor.id,
          note: body.note ?? null,
        },
      });
      await recordAudit(
        request,
        actor,
        {
          action: "order.status_changed",
          targetType: "Order",
          targetId: id,
          metadata: { from: order.status, to: body.status },
        },
        tx,
      );
      return result;
    });

    // A finished order no longer needs its transfer screenshot (owner, 2026-12-10).
    if (FINISHED.includes(body.status)) {
      await deleteProofs(id);
      if (updated.paymentProofPath)
        await prisma.order.update({ where: { id }, data: { paymentProofPath: null } });
    }

    return {
      order: { id: updated.id, status: updated.status, number: updated.number },
      allowedTransitions: nextStatuses(updated.status),
    };
  });

  app.patch("/v1/admin/orders/:id/notes", async (request) => {
    const actor = await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const body = orderNotesSchema.parse(request.body);
    const order = await prisma.order.update({
      where: { id },
      data: { internalNotes: body.internalNotes },
    });
    await recordAudit(request, actor, {
      action: "order.notes_updated",
      targetType: "Order",
      targetId: id,
    });
    return { order: { id: order.id, internalNotes: order.internalNotes } };
  });

  /** Everything a printable invoice needs, resolved on the server. */
  app.get("/v1/admin/orders/:id/invoice", async (request) => {
    await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const [order, settings] = await Promise.all([
      prisma.order.findUnique({ where: { id }, include: { items: true } }),
      readSettings(),
    ]);
    if (!order) throw notFound("الطلب غير موجود", "ORDER_NOT_FOUND");
    return {
      invoice: {
        number: order.number,
        issuedAt: order.createdAt.toISOString(),
        store: {
          name: settings.store.name,
          // WhatsApp is the shop's only contact number (owner, 2026-12-11); the old call number is not shown.
          whatsapp: settings.store.whatsapp,
          email: settings.store.email,
        },
        customer: {
          name: order.customerName,
          phone: order.phone,
          alternatePhone: order.alternatePhone,
          governorate: order.governorate,
          area: order.area,
          addressLine: order.addressLine,
          landmark: order.landmark,
        },
        items: order.items.map((item) => ({
          name: item.nameSnapshot,
          sku: item.skuSnapshot,
          variant: item.variantSnapshot,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        })),
        totals: {
          subtotal: order.subtotal,
          discount: order.discount,
          shipping: order.shipping,
          shippingDiscount: order.shippingDiscount,
          total: order.total,
          currency: settings.shipping.currency,
        },
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        couponCode: order.couponCode,
        notes: order.customerNotes,
      },
    };
  });

  /* ------------------------------------------------------------ customers */

  app.get("/v1/admin/customers", async (request) => {
    await requireAdmin(request);
    const query = paginationSchema
      .extend({ q: z.string().trim().max(80).optional() })
      .parse(request.query);
    const where: Prisma.CustomerWhereInput = query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { phone: { contains: query.q } },
            { email: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          orders: { select: { total: true, status: true, createdAt: true } },
          _count: { select: { orders: true } },
        },
      }),
      prisma.customer.count({ where }),
    ]);
    return {
      items: items.map((customer) => {
        const paid = customer.orders.filter(
          (order) =>
            order.status !== "CANCELLED" && order.status !== "RETURNED",
        );
        const lastOrder = customer.orders
          .map((order) => order.createdAt.getTime())
          .sort((a, b) => b - a)[0];
        return {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          hasAccount: Boolean(customer.passwordHash),
          orderCount: customer._count.orders,
          lifetimeValue: paid.reduce((sum, order) => sum + order.total, 0),
          lastOrderAt: lastOrder ? new Date(lastOrder).toISOString() : null,
          createdAt: customer.createdAt.toISOString(),
        };
      }),
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  });

  app.get("/v1/admin/customers/:id", async (request) => {
    await requireAdmin(request);
    const { id } = idParam.parse(request.params);
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        addresses: true,
        orders: {
          orderBy: { createdAt: "desc" },
          include: { items: { select: { quantity: true } } },
        },
      },
    });
    if (!customer) throw notFound("العميلة غير موجودة", "CUSTOMER_NOT_FOUND");
    return {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        hasAccount: Boolean(customer.passwordHash),
        createdAt: customer.createdAt.toISOString(),
        addresses: customer.addresses,
        orders: customer.orders.map((order) => ({
          id: order.id,
          number: order.number,
          status: order.status,
          total: order.total,
          createdAt: order.createdAt.toISOString(),
          itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        })),
      },
    };
  });
}
