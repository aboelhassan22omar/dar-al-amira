import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, ReviewStatus, type Prisma } from "@amira/database";
import {
  couponPatchSchema,
  couponSchema,
  paginationSchema,
  reviewModerationSchema,
  settingsPatchSchema,
} from "@amira/validation";
import { recordAudit } from "../lib/audit.js";
import { conflict, notFound } from "../lib/errors.js";
import { MANAGERS, requireAdmin, requireRole } from "../lib/session.js";
import { readSettings, SETTING_KEYS } from "../lib/settings.js";

const idParam = z.object({ id: z.string().min(1) });

export async function registerAdminMarketingRoutes(app: FastifyInstance) {
  /* -------------------------------------------------------------- coupons */

  app.get("/v1/admin/coupons", async (request) => {
    await requireAdmin(request);
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
      include: { products: true, categories: true },
    });
    return {
      coupons: coupons.map((coupon) => ({
        ...coupon,
        productIds: coupon.products.map((entry) => entry.productId),
        categoryIds: coupon.categories.map((entry) => entry.categoryId),
        products: undefined,
        categories: undefined,
      })),
    };
  });

  app.post("/v1/admin/coupons", async (request, reply) => {
    const actor = await requireRole(request, MANAGERS);
    const body = couponSchema.parse(request.body);
    if (await prisma.coupon.findUnique({ where: { code: body.code } }))
      throw conflict("هذا الكود موجود بالفعل", "COUPON_EXISTS");
    const coupon = await prisma.coupon.create({
      data: {
        code: body.code,
        type: body.type,
        value: body.value,
        minCartValue: body.minCartValue ?? null,
        startsAt: body.startsAt ?? null,
        endsAt: body.endsAt ?? null,
        usageLimit: body.usageLimit ?? null,
        perCustomerLimit: body.perCustomerLimit ?? null,
        active: body.active,
        products: { create: body.productIds.map((productId) => ({ productId })) },
        categories: {
          create: body.categoryIds.map((categoryId) => ({ categoryId })),
        },
      },
    });
    await recordAudit(request, actor, {
      action: "coupon.created",
      targetType: "Coupon",
      targetId: coupon.id,
      metadata: { code: coupon.code, type: coupon.type, value: coupon.value },
    });
    return reply.status(201).send({ coupon });
  });

  app.patch("/v1/admin/coupons/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = couponPatchSchema.parse(request.body);
    const data: Prisma.CouponUpdateInput = {};
    if (body.code !== undefined) data.code = body.code;
    if (body.type !== undefined) data.type = body.type;
    if (body.value !== undefined) data.value = body.value;
    if (body.minCartValue !== undefined)
      data.minCartValue = body.minCartValue ?? null;
    if (body.startsAt !== undefined) data.startsAt = body.startsAt ?? null;
    if (body.endsAt !== undefined) data.endsAt = body.endsAt ?? null;
    if (body.usageLimit !== undefined) data.usageLimit = body.usageLimit ?? null;
    if (body.perCustomerLimit !== undefined)
      data.perCustomerLimit = body.perCustomerLimit ?? null;
    if (body.active !== undefined) data.active = body.active;

    await prisma.$transaction(async (tx) => {
      await tx.coupon.update({ where: { id }, data });
      if (body.productIds) {
        await tx.couponProduct.deleteMany({ where: { couponId: id } });
        for (const productId of body.productIds)
          await tx.couponProduct.create({ data: { couponId: id, productId } });
      }
      if (body.categoryIds) {
        await tx.couponCategory.deleteMany({ where: { couponId: id } });
        for (const categoryId of body.categoryIds)
          await tx.couponCategory.create({ data: { couponId: id, categoryId } });
      }
    });
    await recordAudit(request, actor, {
      action: "coupon.updated",
      targetType: "Coupon",
      targetId: id,
    });
    const coupon = await prisma.coupon.findUniqueOrThrow({ where: { id } });
    return { coupon };
  });

  app.delete("/v1/admin/coupons/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon) throw notFound("الكوبون غير موجود", "COUPON_NOT_FOUND");
    if (coupon.usageCount > 0) {
      // A used code stays on record so past orders keep their explanation; it is
      // switched off instead of removed.
      await prisma.coupon.update({ where: { id }, data: { active: false } });
      await recordAudit(request, actor, {
        action: "coupon.deactivated",
        targetType: "Coupon",
        targetId: id,
        metadata: { reason: "already_used", usageCount: coupon.usageCount },
      });
      return {
        ok: true,
        deactivated: true,
        message: "الكوبون مستخدم في طلبات، فتم إيقافه بدل حذفه",
      };
    }
    await prisma.coupon.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "coupon.deleted",
      targetType: "Coupon",
      targetId: id,
    });
    return { ok: true, deactivated: false };
  });

  /* -------------------------------------------------------------- reviews */

  app.get("/v1/admin/reviews", async (request) => {
    await requireAdmin(request);
    const query = paginationSchema
      .extend({
        status: z.enum(["PENDING", "APPROVED", "REJECTED", "HIDDEN"]).optional(),
      })
      .parse(request.query);
    const where: Prisma.ReviewWhereInput = query.status
      ? { status: query.status }
      : {};
    const [items, total, counts] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { product: { select: { nameAr: true, slug: true } } },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.review.count({ where }),
      prisma.review.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    return {
      items: items.map((review) => ({
        ...review,
        createdAt: review.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pages: Math.max(1, Math.ceil(total / query.limit)),
      counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
    };
  });

  app.patch("/v1/admin/reviews/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    const body = reviewModerationSchema.parse(request.body);
    const review = await prisma.review.update({
      where: { id },
      data: { status: body.status as ReviewStatus },
    });
    await recordAudit(request, actor, {
      action: "review.moderated",
      targetType: "Review",
      targetId: id,
      metadata: { status: body.status },
    });
    return { review };
  });

  app.delete("/v1/admin/reviews/:id", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const { id } = idParam.parse(request.params);
    await prisma.review.delete({ where: { id } });
    await recordAudit(request, actor, {
      action: "review.deleted",
      targetType: "Review",
      targetId: id,
    });
    return { ok: true };
  });

  /* ------------------------------------------------------------- settings */

  app.get("/v1/admin/settings", async (request) => {
    await requireAdmin(request);
    return { settings: await readSettings() };
  });

  /**
   * Settings are saved per key so a partial form submit cannot blank out a
   * section the owner did not open.
   */
  app.put("/v1/admin/settings", async (request) => {
    const actor = await requireRole(request, MANAGERS);
    const body = settingsPatchSchema.parse(request.body);
    const entries = SETTING_KEYS.filter((key) => body[key] !== undefined).map(
      (key) => [key, body[key]] as const,
    );
    if (!entries.length) return { settings: await readSettings() };

    await prisma.$transaction(async (tx) => {
      for (const [key, value] of entries)
        await tx.setting.upsert({
          where: { key },
          create: { key, value: value as Prisma.InputJsonValue },
          update: { value: value as Prisma.InputJsonValue },
        });
      await recordAudit(
        request,
        actor,
        {
          action: "settings.updated",
          targetType: "Setting",
          metadata: { keys: entries.map(([key]) => key) },
        },
        tx,
      );
    });
    return { settings: await readSettings() };
  });
}
