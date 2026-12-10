import argon2 from "argon2";
import { ensureStoreCategories, prisma } from "@amira/database";
import type { FastifyBaseLogger } from "fastify";

/**
 * What the store needs to exist before anyone uses it (there is no seed script any more, owner
 * 2026-12-10). It runs every time the API starts and only creates what is missing; it never changes
 * what the owner has edited.
 *
 *   - The three categories: khimars, niqabs, veils.
 *   - The owner's account, only when there is no account at all. Its password comes from
 *     ADMIN_BOOTSTRAP_PASSWORD; after that the owner changes it from the admin settings.
 */

export async function ensureStoreBasics(log: FastifyBaseLogger) {
  await ensureStoreCategories(prisma);

  if ((await prisma.adminUser.count()) === 0) {
    const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
    if (!password) {
      log.warn("no_admin_account: set ADMIN_BOOTSTRAP_PASSWORD once to create the owner's account");
      return;
    }
    await prisma.adminUser.create({
      data: {
        email: "owner@dar-al-amira.local",
        name: "صاحب المتجر",
        role: "OWNER",
        passwordHash: await argon2.hash(password),
      },
    });
    log.info("owner_account_created");
  }
}
