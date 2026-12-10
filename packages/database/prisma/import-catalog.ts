/**
 * Brings a fresh database up to the store's catalogue (run by `db-init` on every deploy, after the
 * migrations). It only ever ADDS what is missing:
 *
 *   - each catalog/<slug>/product.json whose product is not in the store yet (import-product --only-new);
 *     a product that exists is never touched, so the owner's edits in the admin stay;
 *   - each settings key from default-settings.json that is not saved yet (shipping zones, contact…);
 *     a saved setting is never overwritten.
 *
 * The owner's account is created by the API itself when it starts.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import { ensureStoreCategories } from "../src/categories";

const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = path.resolve(here, "../../../catalog");
const db = new PrismaClient();

async function main() {
  const defaults = JSON.parse(readFileSync(path.join(here, "default-settings.json"), "utf8")) as Record<string, unknown>;
  for (const [key, value] of Object.entries(defaults)) {
    const saved = await db.setting.findUnique({ where: { key } });
    if (saved) continue;
    await db.setting.create({ data: { key, value: value as Prisma.InputJsonValue } });
    console.log(`Setting ${key}: added`);
  }

  if (!existsSync(catalog)) {
    console.log("No catalog folder: no products to add");
    return;
  }
  // A product needs its category: the same three the API makes (this runs before the API starts).
  await ensureStoreCategories(db);

  for (const slug of readdirSync(catalog).sort()) {
    if (!existsSync(path.join(catalog, slug, "product.json"))) continue;
    // Node itself with the tsx loader: works the same on Windows and in the Linux container.
    execFileSync(process.execPath, ["--import", "tsx", path.join(here, "import-product.ts"), path.join(catalog, slug), "--only-new"], {
      stdio: "inherit",
      env: process.env,
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
