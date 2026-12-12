import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  looksLike,
  MAX_MEDIA_BYTES,
  readLocalMedia,
  saveLocalMedia,
  verifyUploadTicket,
} from "@amira/storage";
import { badRequest, notFound } from "../lib/errors.js";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/**
 * Product photos on the API's own disk (used when no S3 bucket is configured, as in production).
 * The admin asks /v1/admin/media/upload-url for a signed URL, PUTs the photo here, and the store
 * serves it back at /media/<key> (nginx passes /media/ on the store's address to the API).
 */
export async function registerMediaRoutes(app: FastifyInstance) {
  // Raw image bodies. The transfer-screenshot route may have registered some of these types already.
  for (const type of IMAGE_TYPES)
    if (!app.hasContentTypeParser(type))
      app.addContentTypeParser(type, { parseAs: "buffer" }, (_request, body, done) => done(null, body));

  app.put(
    "/v1/admin/media/upload",
    { bodyLimit: MAX_MEDIA_BYTES, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const query = z
        .object({ ticket: z.string().min(10).max(2000), sig: z.string().min(10).max(200) })
        .parse(request.query);
      // The signed ticket is the permission (like an S3 presigned URL): only the admin could get one.
      const ticket = verifyUploadTicket(query.ticket, query.sig);
      if (!ticket) throw badRequest("رابط الرفع انتهى أو مش صحيح، جرّبي ترفعي الصورة تاني", "UPLOAD_LINK_INVALID");
      const type = String(request.headers["content-type"] ?? "").split(";")[0]!.trim();
      const body = request.body;
      if (type !== ticket.type || !Buffer.isBuffer(body) || body.length === 0 || body.length > ticket.size || !looksLike(type, body))
        return reply.status(415).send({ error: "ارفعي صورة JPG أو PNG أو WebP أو AVIF", code: "BAD_IMAGE" });
      await saveLocalMedia(ticket.key, body);
      request.log.info({ key: ticket.key, size: body.length }, "media_uploaded");
      return reply.status(200).send({ ok: true });
    },
  );

  app.get("/media/*", { config: { rateLimit: false } }, async (request, reply) => {
    const key = (request.params as { "*": string })["*"];
    const file = await readLocalMedia(key);
    if (!file) throw notFound("الصورة مش موجودة", "MEDIA_NOT_FOUND");
    return (
      reply
        .header("content-type", file.type)
        .header("content-length", file.size)
        // Keys are unique (time + random id), so a photo never changes under its address.
        .header("cache-control", "public, max-age=31536000, immutable")
        // The admin (another address) shows these photos too.
        .header("cross-origin-resource-policy", "cross-origin")
        .header("x-content-type-options", "nosniff")
        .send(file.stream)
    );
  });
}
