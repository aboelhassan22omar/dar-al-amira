import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Transfer screenshots (Vodafone Cash, InstaPay) hold personal and financial details, so they are
 * kept on the API's own disk, outside any public folder, and only the admin can read them back.
 * Production mounts UPLOAD_DIR as a volume.
 *
 * They are not kept forever (owner, 2026-12-10): a screenshot only confirms the money arrived so the
 * order can be prepared. Once the order is finished (delivered, cancelled or returned) it is deleted,
 * and a new upload replaces the previous one.
 */
const uploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? "uploads", "payment-proofs");

const FORMATS = [
  { type: "image/jpeg", ext: "jpg", ok: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", ok: (b: Buffer) => b.subarray(0, 4).toString("hex") === "89504e47" },
  { type: "image/webp", ext: "webp", ok: (b: Buffer) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" },
] as const;

export const PROOF_TYPES = FORMATS.map((format) => format.type);
export const MAX_PROOF_BYTES = 8 * 1024 * 1024;

/** Checks the file really is the image it claims to be, saves it, and returns its stored name. */
export async function saveProof(orderId: string, contentType: string, body: Buffer): Promise<string | null> {
  const format = FORMATS.find((entry) => entry.type === contentType);
  if (!format || !format.ok(body)) return null;
  await mkdir(uploadRoot(), { recursive: true });
  const name = `${orderId}-${Date.now()}-${randomBytes(3).toString("hex")}.${format.ext}`;
  await writeFile(path.join(uploadRoot(), name), body);
  await deleteProofs(orderId, name);
  return name;
}

/** Deletes every screenshot of an order (except `keep`). Order ids are cuids, so the prefix is exact. */
export async function deleteProofs(orderId: string, keep?: string): Promise<number> {
  if (!/^[a-z0-9]+$/i.test(orderId)) return 0;
  const names = await readdir(uploadRoot()).catch(() => [] as string[]);
  const doomed = names.filter((name) => name.startsWith(`${orderId}-`) && name !== keep);
  await Promise.all(doomed.map((name) => rm(path.join(uploadRoot(), name), { force: true })));
  return doomed.length;
}

export async function readProof(name: string): Promise<{ body: Buffer; type: string } | null> {
  // Stored names only: never a path from outside.
  if (!/^[a-z0-9]+-\d+-[0-9a-f]{6}\.(jpg|png|webp)$/i.test(name)) return null;
  try {
    const body = await readFile(path.join(uploadRoot(), name));
    const ext = name.split(".").pop()!.toLowerCase();
    return { body, type: ext === "jpg" ? "image/jpeg" : `image/${ext}` };
  } catch {
    return null;
  }
}
