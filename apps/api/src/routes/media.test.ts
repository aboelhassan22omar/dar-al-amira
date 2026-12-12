/**
 * Product photos on the API's own disk (no S3 bucket, as in production). No database needed.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createStorage } from "@amira/storage";
import { buildApp } from "../app.js";

const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(40)]);
let app: FastifyInstance;
let dir = "";
const saved = { MEDIA_DIR: process.env.MEDIA_DIR, PUBLIC_API_URL: process.env.PUBLIC_API_URL, S3_BUCKET: process.env.S3_BUCKET };

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "amira-media-"));
  process.env.MEDIA_DIR = dir;
  process.env.PUBLIC_API_URL = "https://store.example";
  delete process.env.S3_BUCKET;
  app = await buildApp({ logger: false });
});

afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
  for (const [key, value] of Object.entries(saved))
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
});

const prepare = async (key = "products/1-abc.png", size = png.length) => {
  const storage = createStorage();
  expect(storage.kind).toBe("local");
  await storage.ensureBucket();
  const upload = await storage.createUpload({ key, mimeType: "image/png", size });
  const url = new URL(upload.uploadUrl);
  return { ...upload, path: url.pathname + url.search };
};

describe("local media storage", () => {
  it("uploads with the signed URL and serves the photo publicly", async () => {
    const upload = await prepare();
    expect(upload.publicUrl).toBe("https://store.example/media/products/1-abc.png");
    const put = await app.inject({ method: "PUT", url: upload.path, headers: { "content-type": "image/png" }, payload: png });
    expect(put.statusCode).toBe(200);
    const get = await app.inject({ method: "GET", url: "/media/products/1-abc.png" });
    expect(get.statusCode).toBe(200);
    expect(get.headers["content-type"]).toBe("image/png");
    expect(get.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(get.rawPayload.equals(png)).toBe(true);
  });

  it("refuses a tampered link, a wrong type and a file that is not the image it claims", async () => {
    const upload = await prepare("products/2-abc.png");
    const tampered = await app.inject({
      method: "PUT",
      url: upload.path.replace("sig=", "sig=x"),
      headers: { "content-type": "image/png" },
      payload: png,
    });
    expect(tampered.statusCode).toBe(400);
    const wrongType = await app.inject({ method: "PUT", url: upload.path, headers: { "content-type": "image/jpeg" }, payload: png });
    expect(wrongType.statusCode).toBe(415);
    const fake = await app.inject({ method: "PUT", url: upload.path, headers: { "content-type": "image/png" }, payload: Buffer.alloc(48) });
    expect(fake.statusCode).toBe(415);
  });

  it("never serves anything outside the media folder", async () => {
    for (const url of ["/media/../package.json", "/media/products/..%2F..%2Fx.png", "/media/missing.png"])
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(404);
    await expect(createStorage().createUpload({ key: "../x.png", mimeType: "image/png", size: 10 })).rejects.toThrow();
  });
});
