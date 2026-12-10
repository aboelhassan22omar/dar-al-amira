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
export function createStorage(env = process.env) {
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
    async createUpload(input: { key: string; mimeType: string; size: number }) {
      if (!allowed.has(input.mimeType) || input.size > 12_000_000)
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
