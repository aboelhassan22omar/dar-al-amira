import type { FastifyInstance } from "fastify";
import { prisma, type Prisma } from "@amira/database";
import { analyticsBatchSchema } from "@amira/validation";

/**
 * Store events are kept first-party: they are written to our own database and
 * power the Admin analytics screens. No third-party pixel, no personal data —
 * the session id is a random value the browser generates per visit.
 */
export async function registerAnalyticsRoutes(app: FastifyInstance) {
  app.post(
    "/v1/analytics/events",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const input = analyticsBatchSchema.parse(request.body);
      await prisma.analyticsEvent.createMany({
        data: input.events.map((event) => ({
          name: event.name,
          sessionId: input.sessionId,
          path: event.path ?? null,
          ...(event.payload
            ? { payload: event.payload as Prisma.InputJsonValue }
            : {}),
        })),
      });
      return reply.status(202).send({ accepted: input.events.length });
    },
  );
}
