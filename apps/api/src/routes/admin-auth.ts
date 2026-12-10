import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { prisma } from "@amira/database";
import { badRequest, unauthorized } from "../lib/errors.js";
import {
  ADMIN_COOKIE,
  issueAdminSession,
  requireAdmin,
  revokeAdminSession,
} from "../lib/session.js";
import { recordAudit } from "../lib/audit.js";

/** The panel asks for a password only (owner, 2026-12-10): no email or username. */
const credentials = z.object({
  password: z.string().min(1).max(200),
});

export async function registerAdminAuthRoutes(app: FastifyInstance) {
  app.post(
    "/v1/admin/login",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      const body = credentials.parse(request.body);
      // The password says who is signing in: each active account is checked (there are only a few).
      // The owner's account comes first. The rate limit above (5 tries per 15 minutes) guards the
      // short password.
      const accounts = await prisma.adminUser.findMany({
        where: { active: true },
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      });
      let user: (typeof accounts)[number] | undefined;
      for (const account of accounts)
        if (await argon2.verify(account.passwordHash, body.password).catch(() => false)) {
          user = account;
          break;
        }
      if (!user) {
        request.log.warn("admin_login_failed");
        throw unauthorized("كلمة المرور غلط", "INVALID_CREDENTIALS");
      }

      await issueAdminSession(reply, user.id);
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "admin.signed_in",
          targetType: "AdminUser",
          targetId: user.id,
          requestId: String(request.id),
        },
      });
      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      };
    },
  );

  app.post("/v1/admin/logout", async (request, reply) => {
    await revokeAdminSession(request);
    return reply.clearCookie(ADMIN_COOKIE, { path: "/" }).send({ ok: true });
  });

  app.get("/v1/admin/me", async (request) => {
    const actor = await requireAdmin(request);
    return { user: actor };
  });

  app.post("/v1/admin/password", async (request) => {
    const actor = await requireAdmin(request);
    const body = z
      .object({
        currentPassword: z.string().min(1).max(200),
        newPassword: z.string().min(6, "كلمة المرور لازم تبقى 6 حروف أو أرقام على الأقل").max(200),
      })
      .parse(request.body);
    const user = await prisma.adminUser.findUniqueOrThrow({
      where: { id: actor.id },
    });
    if (!(await argon2.verify(user.passwordHash, body.currentPassword)))
      throw unauthorized("كلمة المرور الحالية غير صحيحة", "INVALID_CREDENTIALS");
    // The password alone picks the account at login, so two accounts cannot share one.
    const others = await prisma.adminUser.findMany({ where: { active: true, id: { not: actor.id } } });
    for (const other of others)
      if (await argon2.verify(other.passwordHash, body.newPassword).catch(() => false))
        throw badRequest("اختاري كلمة مرور تانية", "PASSWORD_TAKEN");

    await prisma.adminUser.update({
      where: { id: actor.id },
      data: { passwordHash: await argon2.hash(body.newPassword) },
    });
    // Changing a password invalidates every other session for that account.
    await prisma.adminSession.deleteMany({ where: { userId: actor.id } });
    await recordAudit(request, actor, {
      action: "admin.password_changed",
      targetType: "AdminUser",
      targetId: actor.id,
    });
    return { ok: true, message: "تم تغيير كلمة المرور، سجّلي الدخول من جديد" };
  });
}
