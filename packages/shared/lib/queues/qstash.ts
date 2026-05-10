import { Client } from '@upstash/qstash';

/**
 * Upstash QStash queue abstraction.
 *
 * The ONLY file that may import `@upstash/qstash`. App code enqueues
 * via these helpers and never touches the SDK directly.
 *
 * QStash signature verification on incoming webhooks lives in
 * `apps/creator/app/api/webhooks/qstash/[task]/route.ts` and uses
 * `verifyQstashSignature()` below.
 */
export type EnqueueOptions = {
  /** Topic / target URL to invoke. */
  url: string;
  body: unknown;
  /** Optional retry count (default: 3). */
  retries?: number;
  /** Optional delay in seconds. */
  delaySec?: number;
};

let clientSingleton: Client | null = null;

function getClient(): Client {
  if (!clientSingleton) {
    if (!process.env.QSTASH_TOKEN) {
      throw new Error('QSTASH_TOKEN is not set');
    }
    clientSingleton = new Client({ token: process.env.QSTASH_TOKEN });
  }
  return clientSingleton;
}

export async function enqueue(opts: EnqueueOptions): Promise<{ messageId: string }> {
  const res = await getClient().publishJSON({
    url: opts.url,
    body: opts.body,
    retries: opts.retries ?? 3,
    delay: opts.delaySec,
  });
  return { messageId: res.messageId };
}

/**
 * Verify a QStash webhook signature. Throws on mismatch.
 * Real implementation wired in Phase 1H. Skeleton here so callers can typecheck.
 */
export async function verifyQstashSignature(
  _signature: string,
  _bodyText: string,
): Promise<void> {
  if (!process.env.QSTASH_CURRENT_SIGNING_KEY) {
    throw new Error('QSTASH_CURRENT_SIGNING_KEY is not set');
  }
  // Phase 1H: use @upstash/qstash Receiver to verify with current + next signing keys.
  throw new Error('verifyQstashSignature not implemented (Phase 1H)');
}

export const qstash = { enqueue, verifyQstashSignature };
