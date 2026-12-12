import type { FastifyInstance } from "fastify";
import {
  calculatePricing,
  couponRejectionMessages,
  orderNumber,
  quoteShipping,
  resolveShippingZone,
  validateCoupon,
} from "@amira/commerce";
import { prisma, ProductStatus } from "@amira/database";
import { checkoutSchema } from "@amira/validation";
import { badRequest, conflict } from "../lib/errors.js";
import { currentCustomer } from "../lib/session.js";
import { paymentFee, readSettings, readShippingSettings } from "../lib/settings.js";
import { notifyOrderCreated } from "../lib/zahzah.js";

export async function registerCheckoutRoutes(app: FastifyInstance) {
  app.post(
    "/v1/checkout",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const input = checkoutSchema.parse(request.body);
      const sessionCustomer = await currentCustomer(request);
      const shippingSettings = await readShippingSettings();
      // The fee comes from the owner's settings, never from the browser.
      const payment = (await readSettings()).payment;
      const fee = paymentFee(payment, input.paymentMethod);
      // Where the money goes, from the live settings (the storefront's copy can be minutes old).
      const transferTo =
        input.paymentMethod === "vodafone_cash"
          ? payment.vodafoneCash.number
          : input.paymentMethod === "instapay"
            ? payment.instapay.address
            : null;
      if (fee === null)
        throw badRequest("طريقة الدفع دي مش متاحة دلوقتي، اختاري طريقة تانية", "PAYMENT_METHOD_UNAVAILABLE");
      // Only places in the owner's shipping table can be ordered to (e.g. شمال سيناء is not in it, and in
      // مطروح only مرسى مطروح and الساحل الشمالي): never charge a made-up default price.
      if (
        shippingSettings.zones.some((zone) => zone.active) &&
        !resolveShippingZone(shippingSettings, { governorate: input.governorate, area: input.area })
      )
        throw badRequest(
          "الشحن للمكان ده مش متاح من الموقع، كلمينا على واتساب ونتفق على التوصيل",
          "SHIPPING_UNAVAILABLE",
        );

      const order = await prisma.$transaction(
        async (tx) => {
          const cart = await tx.cart.findUnique({
            where: { token: input.cartToken },
            include: {
              items: {
                include: {
                  variant: { include: { product: true, color: true } },
                },
              },
            },
          });
          if (!cart)
            throw badRequest(
              "انتهت صلاحية السلة، أضيفي القطع من جديد",
              "CART_NOT_FOUND",
            );
          if (!cart.items.length) throw badRequest("السلة فارغة", "EMPTY_CART");

          for (const item of cart.items) {
            if (
              !item.variant.active ||
              item.variant.product.status !== ProductStatus.ACTIVE
            )
              throw conflict(
                `${item.variant.product.nameAr} لم يعد متاحًا`,
                "VARIANT_UNAVAILABLE",
              );
            if (item.variant.soldOut)
              throw conflict(
                `اللون ده خلص: ${item.variant.product.nameAr}${item.variant.color ? ` (${item.variant.color.nameAr}${item.variant.size ? ` - ${item.variant.size}` : ""})` : ""}. شيليه من السلة واختاري لون تاني`,
                "SOLD_OUT",
              );
          }

          // Prices come from the catalogue inside the transaction; a stale price
          // in the browser can never influence the recorded order.
          const lines = cart.items.map((item) => ({
            unitPrice:
              item.variant.product.price + item.variant.priceAdjustment,
            quantity: item.quantity,
            productId: item.variant.productId,
            categoryId: item.variant.product.categoryId,
          }));

          let couponRule: Parameters<typeof calculatePricing>[2];
          let couponCode: string | null = null;
          if (cart.couponCode) {
            const record = await tx.coupon.findUnique({
              where: { code: cart.couponCode },
              include: { products: true, categories: true },
            });
            const customerUsage = await tx.order.count({
              where: { phone: input.phone, couponCode: cart.couponCode },
            });
            const result = validateCoupon(
              record
                ? {
                    code: record.code,
                    type: record.type,
                    value: record.value,
                    minCartValue: record.minCartValue,
                    startsAt: record.startsAt,
                    endsAt: record.endsAt,
                    usageLimit: record.usageLimit,
                    perCustomerLimit: record.perCustomerLimit,
                    usageCount: record.usageCount,
                    active: record.active,
                    productIds: record.products.map((entry) => entry.productId),
                    categoryIds: record.categories.map(
                      (entry) => entry.categoryId,
                    ),
                  }
                : null,
              { lines, customerUsage },
            );
            // The code is re-checked here, not trusted from the cart read.
            if (!result.ok)
              throw conflict(
                couponRejectionMessages[result.reason],
                `COUPON_${result.reason}`,
              );
            couponCode = result.coupon.code;
            couponRule = {
              type: result.coupon.type,
              value: result.coupon.value,
              minCartValue: result.coupon.minCartValue,
              ...(result.coupon.productIds?.length
                ? { productIds: result.coupon.productIds }
                : {}),
              ...(result.coupon.categoryIds?.length
                ? { categoryIds: result.coupon.categoryIds }
                : {}),
            };
          }

          const subtotal = lines.reduce(
            (sum, line) => sum + line.unitPrice * line.quantity,
            0,
          );
          const quote = quoteShipping(shippingSettings, subtotal, {
            governorate: input.governorate,
            area: input.area,
          });
          const totals = calculatePricing(lines, quote.rate, couponRule);

          const customer = await tx.customer.upsert({
            where: { phone: input.phone },
            update: {
              name: input.name,
              ...(input.email ? { email: input.email } : {}),
            },
            create: {
              phone: input.phone,
              name: input.name,
              ...(input.email ? { email: input.email } : {}),
            },
          });

          if (input.saveAddress)
            await tx.address.create({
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

          const created = await tx.order.create({
            data: {
              number: orderNumber(),
              customerId: sessionCustomer?.id ?? customer.id,
              customerName: input.name,
              phone: input.phone,
              alternatePhone: input.alternatePhone || null,
              governorate: input.governorate,
              area: input.area,
              addressLine: input.addressLine,
              landmark: input.landmark ?? null,
              customerNotes: input.notes ?? null,
              recipientName: input.recipientName ?? null,
              subtotal: totals.subtotal,
              discount: totals.discount,
              shipping: totals.shipping,
              shippingDiscount: quote.offerDiscount,
              paymentFee: fee,
              total: totals.total + fee,
              couponCode,
              paymentMethod: input.paymentMethod,
              items: {
                create: cart.items.map((item) => {
                  const unitPrice =
                    item.variant.product.price + item.variant.priceAdjustment;
                  return {
                    productId: item.variant.productId,
                    variantId: item.variantId,
                    nameSnapshot: item.variant.product.nameAr,
                    skuSnapshot: item.variant.sku,
                    variantSnapshot: {
                      colorId: item.variant.colorId,
                      colorNameAr: item.variant.color?.nameAr ?? null,
                      colorHex: item.variant.color?.hex ?? null,
                      size: item.variant.size,
                    },
                    unitPrice,
                    quantity: item.quantity,
                    lineTotal: unitPrice * item.quantity,
                  };
                }),
              },
              history: {
                create: { toStatus: "PENDING", note: "تم استلام الطلب" },
              },
            },
            include: { items: true },
          });

          if (couponCode)
            await tx.coupon.update({
              where: { code: couponCode },
              data: { usageCount: { increment: 1 } },
            });

          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          await tx.cart.update({
            where: { id: cart.id },
            data: { couponCode: null },
          });

          return created;
        },
        { isolationLevel: "Serializable", timeout: 15_000 },
      );

      // The marketing system hears about the order in the background (never delays or fails this answer).
      notifyOrderCreated(order.id, request.log);

      await prisma.analyticsEvent.create({
        data: {
          name: "purchase",
          payload: { orderId: order.id, total: order.total },
        },
      });

      request.log.info(
        { orderNumber: order.number, total: order.total },
        "order_created",
      );

      return reply.status(201).send({
        orderId: order.id,
        orderNumber: order.number,
        total: order.total,
        subtotal: order.subtotal,
        discount: order.discount,
        shipping: order.shipping,
        shippingDiscount: order.shippingDiscount,
        paymentFee: order.paymentFee,
        status: order.status,
        paymentMethod: order.paymentMethod,
        transferTo,
      });
    },
  );
}
