import Fastify, { type FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { z } from "zod";
import { HttpError } from "./lib/errors.js";
import { registerAdminAuthRoutes } from "./routes/admin-auth.js";
import { registerAdminCatalogRoutes } from "./routes/admin-catalog.js";
import { registerAdminDataRoutes } from "./routes/admin-data.js";
import { registerAdminInsightRoutes } from "./routes/admin-insights.js";
import { registerAdminMarketingRoutes } from "./routes/admin-marketing.js";
import { registerAdminOrderRoutes } from "./routes/admin-orders.js";
import { registerAnalyticsRoutes } from "./routes/analytics.js";
import { registerCartRoutes } from "./routes/cart.js";
import { registerCatalogRoutes } from "./routes/catalog.js";
import { registerCheckoutRoutes } from "./routes/checkout.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerMediaRoutes } from "./routes/media.js";
import { registerOrderRoutes } from "./routes/orders.js";
import { registerReviewRoutes } from "./routes/reviews.js";

export type BuildOptions = { logger?: boolean };

export async function buildApp(
  options: BuildOptions = {},
): Promise<FastifyInstance> {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32)
    throw new Error("SESSION_SECRET must contain at least 32 characters");

  const app = Fastify({
    logger:
      options.logger === false
        ? false
        : {
            level: process.env.LOG_LEVEL ?? "info",
            // Secrets must never reach the log stream, even at debug level.
            redact: [
              "req.headers.authorization",
              "req.headers.cookie",
              "res.headers['set-cookie']",
              "password",
              "token",
              "passwordHash",
            ],
          },
    genReqId: () => crypto.randomUUID(),
    bodyLimit: 4_000_000,
    trustProxy: true,
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cookie, { secret: sessionSecret });
  await app.register(cors, {
    origin: [
      process.env.STOREFRONT_URL ?? "http://localhost:3000",
      process.env.ADMIN_URL ?? "http://localhost:3001",
    ],
    credentials: true,
    // @fastify/cors only allows GET, HEAD and POST by default: the cart's PUT (add, quantity),
    // DELETE (coupon) and the admin's PATCH were blocked in the browser.
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  await app.register(rateLimit, {
    max: 240,
    timeWindow: "1 minute",
    allowList: (request) => request.url === "/health",
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      request.log.warn(
        { err: error, code: error.code, status: error.statusCode },
        "request_rejected",
      );
      return reply
        .status(error.statusCode)
        .send({ error: error.message, code: error.code, requestId: request.id });
    }
    if (error instanceof z.ZodError) {
      request.log.warn({ issues: error.issues }, "request_invalid");
      return reply.status(400).send({
        error: error.issues[0]?.message ?? "بيانات غير صالحة",
        code: "VALIDATION_FAILED",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
        requestId: request.id,
      });
    }
    const status =
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 500;
    const message =
      error instanceof Error ? error.message : "تعذّر تنفيذ الطلب";
    if (status >= 500) request.log.error({ err: error }, "request_failed");
    else request.log.warn({ err: error }, "request_rejected");
    return reply.status(status).send({
      // A 500 must not leak an internal message to the shopper.
      error: status >= 500 ? "حدث خطأ غير متوقع" : message,
      code: status >= 500 ? "INTERNAL_ERROR" : "REQUEST_FAILED",
      requestId: request.id,
    });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send({
      error: "المسار غير موجود",
      code: "ROUTE_NOT_FOUND",
      requestId: request.id,
    }),
  );

  await registerHealthRoutes(app);
  await registerCatalogRoutes(app);
  await registerCartRoutes(app);
  await registerCheckoutRoutes(app);
  await registerOrderRoutes(app);
  await registerMediaRoutes(app);
  await registerReviewRoutes(app);
  await registerAnalyticsRoutes(app);
  await registerAdminAuthRoutes(app);
  await registerAdminCatalogRoutes(app);
  await registerAdminOrderRoutes(app);
  await registerAdminMarketingRoutes(app);
  await registerAdminInsightRoutes(app);
  await registerAdminDataRoutes(app);

  return app;
}
