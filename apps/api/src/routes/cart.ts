import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma, ProductStatus } from "@amira/database";
import {
  cartAddressSchema,
  cartItemSchema,
  couponCodeSchema,
} from "@amira/validation";
import { loadCart, summariseCart, type Destination } from "../lib/cart.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { currentCustomer } from "../lib/session.js";

const CART_TTL_MS = 30 * 86_400_000;

const tokenParams = z.object({ token: z.string().min(16).max(64) });

const destinationQuery = z.object({
  governorate: z.string().trim().min(2).max(60).optional(),
  area: z.string().trim().min(2).max(80).optional(),
});

const readDestination = (query: unknown): Destination | null => {
  const parsed = destinationQuery.parse(query);
  if (!parsed.governorate) return null;
  return {
    governorate: parsed.governorate,
    ...(parsed.area ? { area: parsed.area } : {}),
  };
};

export async function registerCartRoutes(app: FastifyInstance) {
  app.post("/v1/carts", async (request, reply) => {
    const customer = await currentCustomer(request);
    const cart = await prisma.cart.create({
      data: {
        token: randomBytes(24).toString("base64url"),
        expiresAt: new Date(Date.now() + CART_TTL_MS),
        ...(customer ? { customerId: customer.id } : {}),
      },
    });
    return reply.status(201).send({ token: cart.token });
  });

  app.get("/v1/carts/:token", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const cart = await loadCart(token);
    return summariseCart(cart, readDestination(request.query));
  });

  /**
   * Sets the absolute quantity for a variant. Quantity 0 removes the line, which
   * keeps the client simple: one call covers add, change and remove.
   */
  app.put("/v1/carts/:token/items", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const body = cartItemSchema.parse(request.body);
    const cart = await loadCart(token);

    if (body.quantity === 0) {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id, variantId: body.variantId },
      });
      return summariseCart(await loadCart(token));
    }

    const variant = await prisma.productVariant.findFirst({
      where: {
        id: body.variantId,
        active: true,
        product: { status: ProductStatus.ACTIVE },
      },
    });
    if (!variant) throw notFound("هذه القطعة غير متاحة", "VARIANT_NOT_FOUND");
    // The owner marked this colour (or option) sold out in the admin.
    if (variant.soldOut) throw conflict("اللون ده خلص، اختاري لون تاني", "SOLD_OUT");

    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: { cartId: cart.id, variantId: body.variantId },
      },
      create: {
        cartId: cart.id,
        variantId: body.variantId,
        quantity: body.quantity,
      },
      update: { quantity: body.quantity },
    });
    await prisma.cart.update({
      where: { id: cart.id },
      data: { expiresAt: new Date(Date.now() + CART_TTL_MS) },
    });
    return summariseCart(await loadCart(token), readDestination(request.query));
  });

  app.delete("/v1/carts/:token/items/:variantId", async (request) => {
    const { token, variantId } = tokenParams
      .extend({ variantId: z.string().min(1) })
      .parse(request.params);
    const cart = await loadCart(token);
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, variantId } });
    return summariseCart(await loadCart(token));
  });

  app.post("/v1/carts/:token/coupon", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const { code } = couponCodeSchema.parse(request.body);
    const cart = await loadCart(token);
    if (!cart.items.length)
      throw badRequest("أضيفي قطعة إلى السلة قبل تطبيق الكود", "EMPTY_CART");

    const previousCode = cart.couponCode;
    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: code },
    });
    const destination = readDestination(request.query);
    const attempt = await summariseCart(await loadCart(token), destination);

    // A refused code is not an error: the cart comes back with the reason so the
    // UI can explain it inline. A code that was already working stays applied, so
    // trying a second code and mistyping it does not cost the shopper a discount.
    if (attempt.coupon && attempt.coupon.applied === false) {
      await prisma.cart.update({
        where: { id: cart.id },
        data: { couponCode: previousCode },
      });
      const restored = await summariseCart(await loadCart(token), destination);
      return { ...restored, rejectedCoupon: attempt.coupon };
    }
    return attempt;
  });

  app.delete("/v1/carts/:token/coupon", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const cart = await loadCart(token);
    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponCode: null },
    });
    return summariseCart(await loadCart(token));
  });

  /** Live shipping estimate while the shopper types their address. */
  app.post("/v1/carts/:token/shipping", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const body = cartAddressSchema.parse(request.body);
    const cart = await loadCart(token);
    return summariseCart(cart, {
      governorate: body.governorate,
      ...(body.area ? { area: body.area } : {}),
    });
  });

  /** Attaches a guest cart to the signed-in shopper after login. */
  app.post("/v1/carts/:token/claim", async (request) => {
    const { token } = tokenParams.parse(request.params);
    const customer = await currentCustomer(request);
    const cart = await loadCart(token);
    if (customer && cart.customerId !== customer.id)
      await prisma.cart.update({
        where: { id: cart.id },
        data: { customerId: customer.id },
      });
    return summariseCart(await loadCart(token));
  });
}
