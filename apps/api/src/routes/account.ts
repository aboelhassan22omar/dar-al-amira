import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { prisma, ProductStatus } from "@amira/database";
import {
  addressSchema,
  customerLoginSchema,
  customerRegisterSchema,
} from "@amira/validation";
import { productCardInclude, toProductDto } from "../lib/dto.js";
import { conflict, notFound, unauthorized } from "../lib/errors.js";
import {
  currentCustomer,
  issueCustomerSession,
  requireCustomer,
  revokeCustomerSession,
  CUSTOMER_COOKIE,
} from "../lib/session.js";

const publicCustomer = (customer: {
  id: string;
  name: string;
  phone: string;
  email: string | null;
}) => ({
  id: customer.id,
  name: customer.name,
  phone: customer.phone,
  email: customer.email,
});

export async function registerAccountRoutes(app: FastifyInstance) {
  /**
   * Accounts are optional — guest checkout stays the default path. A shopper who
   * already ordered as a guest has a Customer row with no password; registering
   * with the same phone claims it and keeps the order history.
   */
  app.post(
    "/v1/account/register",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const input = customerRegisterSchema.parse(request.body);
      const existing = await prisma.customer.findUnique({
        where: { phone: input.phone },
      });
      if (existing?.passwordHash)
        throw conflict("يوجد حساب بهذا الرقم، سجّلي الدخول", "ACCOUNT_EXISTS");

      const passwordHash = await argon2.hash(input.password);
      const customer = existing
        ? await prisma.customer.update({
            where: { id: existing.id },
            data: {
              name: input.name,
              passwordHash,
              ...(input.email ? { email: input.email } : {}),
            },
          })
        : await prisma.customer.create({
            data: {
              name: input.name,
              phone: input.phone,
              passwordHash,
              ...(input.email ? { email: input.email } : {}),
            },
          });

      await issueCustomerSession(reply, customer.id);
      return reply.status(201).send({ customer: publicCustomer(customer) });
    },
  );

  app.post(
    "/v1/account/login",
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const input = customerLoginSchema.parse(request.body);
      const customer = await prisma.customer.findUnique({
        where: { phone: input.phone },
      });
      // One message for both branches so the response cannot enumerate numbers.
      if (
        !customer?.passwordHash ||
        !(await argon2.verify(customer.passwordHash, input.password))
      )
        throw unauthorized("بيانات الدخول غير صحيحة", "INVALID_CREDENTIALS");

      await issueCustomerSession(reply, customer.id);
      return { customer: publicCustomer(customer) };
    },
  );

  app.post("/v1/account/logout", async (request, reply) => {
    await revokeCustomerSession(request);
    return reply.clearCookie(CUSTOMER_COOKIE, { path: "/" }).send({ ok: true });
  });

  app.get("/v1/account/me", async (request) => {
    const customer = await currentCustomer(request);
    return { customer: customer ? publicCustomer(customer) : null };
  });

  app.get("/v1/account/orders", async (request) => {
    const customer = await requireCustomer(request);
    const orders = await prisma.order.findMany({
      where: { OR: [{ customerId: customer.id }, { phone: customer.phone }] },
      orderBy: { createdAt: "desc" },
      include: { items: true },
      take: 50,
    });
    return {
      orders: orders.map((order) => ({
        number: order.number,
        status: order.status,
        total: order.total,
        placedAt: order.createdAt.toISOString(),
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        items: order.items.map((item) => ({
          nameSnapshot: item.nameSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          variantSnapshot: item.variantSnapshot,
        })),
      })),
    };
  });

  app.get("/v1/account/addresses", async (request) => {
    const customer = await requireCustomer(request);
    const addresses = await prisma.address.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: "desc" },
    });
    return { addresses };
  });

  app.post("/v1/account/addresses", async (request, reply) => {
    const customer = await requireCustomer(request);
    const input = addressSchema.parse(request.body);
    const address = await prisma.address.create({
      data: {
        customerId: customer.id,
        name: input.name,
        phone: input.phone,
        alternatePhone: input.alternatePhone || null,
        governorate: input.governorate,
        area: input.area,
        addressLine: input.addressLine,
        landmark: input.landmark ?? null,
      },
    });
    return reply.status(201).send({ address });
  });

  app.delete("/v1/account/addresses/:id", async (request) => {
    const customer = await requireCustomer(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const deleted = await prisma.address.deleteMany({
      where: { id, customerId: customer.id },
    });
    if (!deleted.count) throw notFound("العنوان غير موجود", "ADDRESS_NOT_FOUND");
    return { ok: true };
  });

  /* ------------------------------------------------------------- wishlist */

  const wishlistFor = async (customerId: string) =>
    (await prisma.wishlist.findFirst({ where: { customerId } })) ??
    prisma.wishlist.create({ data: { customerId } });

  app.get("/v1/account/wishlist", async (request) => {
    const customer = await requireCustomer(request);
    const wishlist = await wishlistFor(customer.id);
    const items = await prisma.wishlistItem.findMany({
      where: { wishlistId: wishlist.id },
      orderBy: { createdAt: "desc" },
      include: { product: { include: productCardInclude } },
    });
    return {
      products: items
        .filter((item) => item.product.status === ProductStatus.ACTIVE)
        .map((item) => toProductDto(item.product)),
    };
  });

  app.post("/v1/account/wishlist", async (request, reply) => {
    const customer = await requireCustomer(request);
    const { productId } = z
      .object({ productId: z.string().min(1) })
      .parse(request.body);
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");
    const wishlist = await wishlistFor(customer.id);
    await prisma.wishlistItem.upsert({
      where: {
        wishlistId_productId: { wishlistId: wishlist.id, productId },
      },
      create: { wishlistId: wishlist.id, productId },
      update: {},
    });
    return reply.status(201).send({ ok: true });
  });

  app.delete("/v1/account/wishlist/:productId", async (request) => {
    const customer = await requireCustomer(request);
    const { productId } = z
      .object({ productId: z.string().min(1) })
      .parse(request.params);
    const wishlist = await wishlistFor(customer.id);
    await prisma.wishlistItem.deleteMany({
      where: { wishlistId: wishlist.id, productId },
    });
    return { ok: true };
  });

  /** Merges a guest wishlist kept in the browser into the account on sign-in. */
  app.post("/v1/account/wishlist/merge", async (request) => {
    const customer = await requireCustomer(request);
    const { productIds } = z
      .object({ productIds: z.array(z.string().min(1)).max(200) })
      .parse(request.body);
    const wishlist = await wishlistFor(customer.id);
    const known = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true },
    });
    for (const product of known)
      await prisma.wishlistItem.upsert({
        where: {
          wishlistId_productId: { wishlistId: wishlist.id, productId: product.id },
        },
        create: { wishlistId: wishlist.id, productId: product.id },
        update: {},
      });
    return { merged: known.length };
  });
}
