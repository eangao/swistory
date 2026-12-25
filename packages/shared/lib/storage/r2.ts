import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageEnv } from "../env";
import type { FileStore } from "./file-store";

/**
 * Cloudflare R2 through its S3 interface. The only file that imports the S3 packages, so changing
 * where files are kept is a change here. `overrides` is for tests, which answer the requests.
 */
export function createR2Store(env: StorageEnv, overrides: S3ClientConfig = {}): FileStore {
  const Bucket = env.R2_BUCKET_NAME;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    // The bucket goes in the path, not the host name.
    forcePathStyle: true,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
    // The S3 client's own extra checksums are an AWS feature; R2 checks a file without them.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    ...overrides,
  });

  return {
    async put(key, bytes, mimeType) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: bytes,
          ContentType: mimeType,
          // A key is never written twice (its name has a random part), so a browser may keep it.
          CacheControl: "private, max-age=31536000, immutable",
        }),
      );
    },
    async get(key) {
      try {
        const { Body, ContentType } = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        if (!Body) throw new Error(`The file store answered with no body for ${key}`);
        return { bytes: await Body.transformToByteArray(), mimeType: ContentType ?? "application/octet-stream" };
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    urlFor(key, { expiresInSeconds }) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: expiresInSeconds });
    },
  };
}
