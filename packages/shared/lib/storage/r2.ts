import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * Cloudflare R2 storage abstraction (S3-compatible).
 *
 * The ONLY file that may import the AWS S3 SDK. Every other file in the app
 * calls these helpers. Switching from R2 to (e.g.) Backblaze B2 = a config change.
 */
export interface UploadOptions {
  key: string;
  contentType: string;
  body: Uint8Array | Buffer | string;
  cacheControl?: string;
}

export interface UploadResult {
  key: string;
  url: string;
}

let clientSingleton: S3Client | null = null;

function getClient(): S3Client {
  if (!clientSingleton) {
    if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
      throw new Error('R2 credentials missing (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)');
    }
    clientSingleton = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return clientSingleton;
}

function bucket(): string {
  if (!process.env.R2_BUCKET_NAME) {
    throw new Error('R2_BUCKET_NAME is not set');
  }
  return process.env.R2_BUCKET_NAME;
}

function publicUrl(key: string): string {
  const base = process.env.R2_PUBLIC_URL?.replace(/\/+$/, '') ?? '';
  return `${base}/${key}`;
}

export async function upload(opts: UploadOptions): Promise<UploadResult> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: opts.key,
      Body: opts.body,
      ContentType: opts.contentType,
      CacheControl: opts.cacheControl ?? 'public, max-age=31536000, immutable',
    }),
  );
  return { key: opts.key, url: publicUrl(opts.key) };
}

export async function remove(key: string): Promise<void> {
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function presignedPutUrl(key: string, contentType: string, expiresInSec = 60 * 5): Promise<string> {
  return getSignedUrl(
    getClient(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
    { expiresIn: expiresInSec },
  );
}

export const r2 = { upload, remove, presignedPutUrl, publicUrl };
