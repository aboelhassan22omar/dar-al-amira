import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma, Role } from "@amira/database";
import { forbidden, unauthorized } from "./errors.js";

export const ADMIN_COOKIE = "amira_admin";
export const CUSTOMER_COOKIE = "amira_customer";

const ADMIN_TTL_MS = 7 * 86_400_000;
const CUSTOMER_TTL_MS = 30 * 86_400_000;

/**
 * Only the hash of a session token is stored, so a database dump cannot be
 * replayed as a set of live sessions.
 */
export const hashToken = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export const newToken = () => randomBytes(32).toString("base64url");

const cookieOptions = (maxAgeSeconds: number) =>
  ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  }) satisfies Parameters<FastifyReply["setCookie"]>[2];

export async function issueAdminSession(reply: FastifyReply, userId: string) {
  const token = newToken();
  await prisma.adminSession.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + ADMIN_TTL_MS),
    },
  });
  reply.setCookie(ADMIN_COOKIE, token, cookieOptions(ADMIN_TTL_MS / 1000));
}

export async function revokeAdminSession(request: FastifyRequest) {
  const token = request.cookies[ADMIN_COOKIE];
  if (!token) return;
  await prisma.adminSession.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export type AdminActor = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export async function requireAdmin(request: FastifyRequest): Promise<AdminActor> {
  const token = request.cookies[ADMIN_COOKIE];
  if (!token) throw unauthorized();
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date() || !session.user.active)
    throw unauthorized();
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  };
}

/**
 * Fulfilment staff may move orders along and adjust stock but must not change
 * prices, coupons, settings or the catalogue.
 */
export async function requireRole(
  request: FastifyRequest,
  roles: readonly Role[],
): Promise<AdminActor> {
  const actor = await requireAdmin(request);
  if (!roles.includes(actor.role)) throw forbidden();
  return actor;
}

export const MANAGERS = [Role.OWNER, Role.MANAGER] as const;
export const OWNERS = [Role.OWNER] as const;

export async function issueCustomerSession(
  reply: FastifyReply,
  customerId: string,
) {
  const token = newToken();
  await prisma.customerSession.create({
    data: {
      tokenHash: hashToken(token),
      customerId,
      expiresAt: new Date(Date.now() + CUSTOMER_TTL_MS),
    },
  });
  reply.setCookie(CUSTOMER_COOKIE, token, cookieOptions(CUSTOMER_TTL_MS / 1000));
}

export async function revokeCustomerSession(request: FastifyRequest) {
  const token = request.cookies[CUSTOMER_COOKIE];
  if (!token) return;
  await prisma.customerSession.deleteMany({
    where: { tokenHash: hashToken(token) },
  });
}

export async function currentCustomer(request: FastifyRequest) {
  const token = request.cookies[CUSTOMER_COOKIE];
  if (!token) return null;
  const session = await prisma.customerSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { customer: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.customer;
}

export async function requireCustomer(request: FastifyRequest) {
  const customer = await currentCustomer(request);
  if (!customer) throw unauthorized();
  return customer;
}
