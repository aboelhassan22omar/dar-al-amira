import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { OrderStatus, prisma, ReviewStatus } from "@amira/database";
import { reviewSchema } from "@amira/validation";
import { notFound } from "../lib/errors.js";
import { currentCustomer } from "../lib/session.js";

export async function registerReviewRoutes(app: FastifyInstance) {
  /**
   * Reviews arrive as PENDING and never appear before an admin approves them, so
   * the product page cannot be used as an open comment box.
   */
  app.post(
    "/v1/products/:slug/reviews",
    { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } },
    async (request, reply) => {
      const { slug } = z.object({ slug: z.string().min(1) }).parse(request.params);
      const input = reviewSchema.parse(request.body);
      const product = await prisma.product.findUnique({ where: { slug } });
      if (!product) throw notFound("المنتج غير موجود", "PRODUCT_NOT_FOUND");

      const customer = await currentCustomer(request);
      const phone = input.phone || customer?.phone;

      // "Verified purchase" is only claimed when a delivered order for this
      // phone actually contains the product.
      const verifiedPurchase = phone
        ? (await prisma.order.count({
            where: {
              phone,
              status: OrderStatus.DELIVERED,
              items: { some: { productId: product.id } },
            },
          })) > 0
        : false;

      await prisma.review.create({
        data: {
          productId: product.id,
          ...(customer ? { customerId: customer.id } : {}),
          customerName: input.customerName,
          rating: input.rating,
          comment: input.comment,
          status: ReviewStatus.PENDING,
          verifiedPurchase,
        },
      });

      return reply.status(202).send({
        status: "pending",
        message: "شكرًا لك، ستظهر المراجعة بعد المراجعة والاعتماد",
        verifiedPurchase,
      });
    },
  );
}
