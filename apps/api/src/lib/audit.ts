import type { FastifyRequest } from "fastify";
import { prisma, type Prisma } from "@amira/database";
import type { AdminActor } from "./session.js";

type Client = Prisma.TransactionClient | typeof prisma;

/**
 * Sensitive admin actions are recorded with the actor, the target and the
 * request id, so a change can be traced back to a single request in the logs.
 * Never pass a password, token or full customer record as metadata.
 */
export async function recordAudit(
  request: FastifyRequest,
  actor: AdminActor,
  entry: {
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: Prisma.InputJsonValue;
  },
  client: Client = prisma,
) {
  await client.auditLog.create({
    data: {
      actorId: actor.id,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      requestId: String(request.id),
      ...(entry.metadata === undefined ? {} : { metadata: entry.metadata }),
    },
  });
}
