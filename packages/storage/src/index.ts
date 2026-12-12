import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import { createReadStream, type ReadStream } from "node:fs";
import path from "node:path";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const allowed = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
export const MAX_MEDIA_BYTES = 12_000_000;

type UploadInput = { key: string; mimeType: string; size: number };
export type PreparedUpload = { uploadUrl: string; publicUrl: string };

/**
 * Where product photos go. With S3_BUCKET set: any S3-compatible bucket (MinIO in development).
 * Without it (production, 2026-12-11: no external account): the API's own disk, MEDIA_DIR on a Docker
 * volume, served back at <PUBLIC_API_URL>/media/<key>. Both keep the same flow for the admin:
 * ask for an upload URL, PUT the file to it, then register the returned public URL.
 */
export function createStorage(env = process.env) {
  return env.S3_BUCKET ? createS3Storage(env) : createLocalStorage(env);
}

function createS3Storage(env: NodeJS.ProcessEnv) {
  const clientOptions = {
    region: env.S3_REGION ?? "us-east-1",
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    ...(env.S3_ACCESS_KEY && env.S3_SECRET_KEY
      ? {
          credentials: {
            accessKeyId: env.S3_ACCESS_KEY,
            secretAccessKey: env.S3_SECRET_KEY,
          },
        }
      : {}),
  };
  const client = new S3Client({
    ...clientOptions,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
  });
  const publicEndpoint = env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT;
  const uploadClient = new S3Client({
    ...clientOptions,
    ...(publicEndpoint ? { endpoint: publicEndpoint } : {}),
  });
  const bucket = env.S3_BUCKET;
  return {
    kind: "s3" as const,
    async ensureBucket() {
      if (!bucket) throw new Error("S3_BUCKET_REQUIRED");
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
      } catch {
        await client.send(new CreateBucketCommand({ Bucket: bucket }));
      }
      await client.send(
        new PutBucketPolicyCommand({
          Bucket: bucket,
          Policy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
              {
                Effect: "Allow",
                Principal: { AWS: ["*"] },
                Action: ["s3:GetObject"],
                Resource: [`arn:aws:s3:::${bucket}/*`],
              },
            ],
          }),
        }),
      );
    },
    async createUpload(input: UploadInput): Promise<PreparedUpload> {
      if (!allowed.has(input.mimeType) || input.size > MAX_MEDIA_BYTES)
        throw new Error("UNSUPPORTED_UPLOAD");
      if (!bucket) throw new Error("S3_BUCKET_REQUIRED");
      const uploadUrl = await getSignedUrl(
        uploadClient,
        new PutObjectCommand({
          Bucket: bucket,
          Key: input.key,
          ContentType: input.mimeType,
          ContentLength: input.size,
        }),
        { expiresIn: 300 },
      );
      const publicBase = (publicEndpoint ?? "").replace(/\/$/, "");
      return {
        uploadUrl,
        publicUrl: `${publicBase}/${bucket}/${input.key}`,
      };
    },
  };
}

/* ------------------------------------------------------------- local disk */

const KEY_PATTERN = /^(?!\/)(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|avif)$/;
const TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export const mediaRoot = (env = process.env) => path.resolve(env.MEDIA_DIR ?? "media");
const publicBase = (env: NodeJS.ProcessEnv) =>
  (env.PUBLIC_API_URL || env.API_URL || "http://localhost:4000").replace(/\/+$/, "");
const secret = (env: NodeJS.ProcessEnv) => {
  const value = env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET_REQUIRED");
  return value;
};
const sign = (payload: string, env: NodeJS.ProcessEnv) =>
  createHmac("sha256", `media-upload:${secret(env)}`).update(payload).digest("base64url");

/** The file a key points at, or null for any key that could leave the media folder. */
function fileFor(key: string, env: NodeJS.ProcessEnv): string | null {
  if (!KEY_PATTERN.test(key)) return null;
  const root = mediaRoot(env);
  const file = path.resolve(root, key);
  return file.startsWith(root + path.sep) ? file : null;
}

function createLocalStorage(env: NodeJS.ProcessEnv) {
  return {
    kind: "local" as const,
    async ensureBucket() {
      await mkdir(mediaRoot(env), { recursive: true });
    },
    /** A signed upload URL on the API itself, valid five minutes, for exactly this key, type and size. */
    async createUpload(input: UploadInput): Promise<PreparedUpload> {
      if (!allowed.has(input.mimeType) || input.size > MAX_MEDIA_BYTES)
        throw new Error("UNSUPPORTED_UPLOAD");
      if (!fileFor(input.key, env)) throw new Error("UNSUPPORTED_UPLOAD");
      const ticket = Buffer.from(
        JSON.stringify({ key: input.key, type: input.mimeType, size: input.size, exp: Date.now() + 300_000 }),
      ).toString("base64url");
      const query = new URLSearchParams({ ticket, sig: sign(ticket, env) });
      return {
        uploadUrl: `${publicBase(env)}/v1/admin/media/upload?${query}`,
        publicUrl: `${publicBase(env)}/media/${input.key}`,
      };
    },
  };
}

export type UploadTicket = { key: string; type: string; size: number };

/** Checks a signed upload URL's ticket: untouched, not expired, for an allowed image. */
export function verifyUploadTicket(
  ticket: string,
  signature: string,
  env = process.env,
): UploadTicket | null {
  const expected = Buffer.from(sign(ticket, env));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(ticket, "base64url").toString("utf8")) as UploadTicket & { exp: number };
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    if (!allowed.has(parsed.type) || !(parsed.size > 0 && parsed.size <= MAX_MEDIA_BYTES)) return null;
    if (!fileFor(parsed.key, env)) return null;
    return { key: parsed.key, type: parsed.type, size: parsed.size };
  } catch {
    return null;
  }
}

/** The file really is the image type it claims (magic bytes), not just by its name. */
export function looksLike(type: string, body: Buffer): boolean {
  if (type === "image/jpeg") return body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  if (type === "image/png") return body.subarray(0, 4).toString("hex") === "89504e47";
  if (type === "image/webp")
    return body.toString("latin1", 0, 4) === "RIFF" && body.toString("latin1", 8, 12) === "WEBP";
  if (type === "image/avif") return body.toString("latin1", 4, 8) === "ftyp" && /avi[fs]/.test(body.toString("latin1", 8, 12));
  return false;
}

/** Writes an uploaded photo (written to a temporary name first, so a half-written file is never served). */
export async function saveLocalMedia(key: string, body: Buffer, env = process.env): Promise<void> {
  const file = fileFor(key, env);
  if (!file) throw new Error("UNSUPPORTED_UPLOAD");
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${Date.now()}.part`;
  await writeFile(temporary, body);
  await rename(temporary, file);
}

/** A stored photo to stream back, or null when the key is invalid or the file does not exist. */
export async function readLocalMedia(
  key: string,
  env = process.env,
): Promise<{ stream: ReadStream; type: string; size: number } | null> {
  const file = fileFor(key, env);
  if (!file) return null;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
    const ext = key.split(".").pop()!.toLowerCase();
    return { stream: createReadStream(file), type: TYPE_BY_EXT[ext] ?? "application/octet-stream", size: info.size };
  } catch {
    return null;
  }
}
