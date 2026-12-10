import type { FastifyInstance } from "fastify";
import { prisma } from "@amira/database";

export async function registerHealthRoutes(app: FastifyInstance) {
  /** Liveness: the process answers. Used by the container healthcheck. */
  app.get("/health", async () => ({ status: "ok", uptime: process.uptime() }));

  /** Readiness: the process answers *and* the database is reachable. */
  app.get("/ready", async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "ready" };
    } catch (error) {
      app.log.error({ err: error }, "readiness_failed");
      return reply.status(503).send({ status: "unavailable" });
    }
  });
}
