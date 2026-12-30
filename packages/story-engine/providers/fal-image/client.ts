import { setTimeout as sleep } from "node:timers/promises";
import { createFalClient, type QueueClient } from "@fal-ai/client";
import { z } from "zod";
import { ProviderError } from "../errors";
import type { Draw, Drawn } from "./draw";

/** How long the service keeps a made file. The job reads it within minutes. */
const KEEP_FILE_SECONDS = 3600;
/** One read, or the cancel. A read that hangs is a bad read like any other. */
const REQUEST_TIMEOUT_MS = 20_000;

const submittedSchema = z.object({ request_id: z.string().min(1) });
const completedSchema = z.object({ status: z.literal("COMPLETED") });

const side = z.number().int().positive().nullable().catch(null);

/** Only the address must be right. A paid picture is not thrown away over what is said about it. */
const imageSchema = z.object({
  url: z.url({ protocol: /^https$/ }),
  content_type: z.string().startsWith("image/").catch("image/jpeg"),
  width: side,
  height: side,
});

/** Only the first picture is used, so nothing after it can lose it. */
const resultSchema = z.object({
  images: z.array(z.unknown()),
  usage: z.object({ cost: z.number().nonnegative() }).nullable().catch(null),
});

/** The service's own flags, one for each picture. A missing or an odd one says nothing. */
const flaggedSchema = z.object({ has_nsfw_concepts: z.array(z.unknown()) });

function isFlagged(data: unknown): boolean {
  const flagged = flaggedSchema.safeParse(data);
  return flagged.success && flagged.data.has_nsfw_concepts.includes(true);
}

const failureSchema = z.object({ detail: z.array(z.unknown()).min(1) });
const refusalSchema = z.object({ type: z.enum(["content_policy_violation", "no_media_generated"]) });
const isRefusalEntry = (entry: unknown) => refusalSchema.safeParse(entry).success;

function parseJson(text: string): { body: unknown } | null {
  try {
    return { body: JSON.parse(text) };
  } catch {
    return null;
  }
}

const isOutage = (status: number) => status === 408 || status === 429 || status >= 500;

function isRefusal(response: Response, text: string): boolean {
  if (response.status !== 422) return false;
  const failure = failureSchema.safeParse(parseJson(text)?.body);
  if (failure.success) return failure.data.detail.some(isRefusalEntry);
  return isRefusalEntry({ type: response.headers.get("x-fal-error-type") });
}

/** Our own words and a status number: the service's message can hold the prompt. */
function toProviderError(response: Response, text: string): ProviderError {
  const { status } = response;
  if (isRefusal(response, text)) return new ProviderError("provider_refused", "The picture service would not make it");
  return isOutage(status)
    ? new ProviderError("provider_unavailable", `The picture service is not available (status ${status})`)
    : new ProviderError("provider_error", `The picture service did not take the request (status ${status})`);
}

/**
 * The `fetch` the package is given. Left alone, the package sends a failed submit up to three more
 * times, and to a second domain too, and each one may be a picture to pay for. It does neither with
 * an error of ours that has no cause, so everything that can go wrong is turned into one here. That
 * includes a connection that drops in the middle of an answer, so the whole answer is read here.
 */
function sendingOnce(send: typeof fetch): typeof fetch {
  return async (url, init) => {
    let response: Response;
    let text: string;
    try {
      response = await send(url, init);
      text = await response.text();
    } catch {
      throw new ProviderError("provider_unavailable", "The picture service could not be reached");
    }
    if (!response.ok) throw toProviderError(response, text);
    const parsed = parseJson(text);
    if (!parsed) throw new ProviderError("invalid_output", "The picture service's answer could not be read");
    return Response.json(parsed.body);
  };
}

function openQueue(apiKey: string, send: typeof fetch): QueueClient {
  // The package takes the key from the environment when none is given, so it is always given.
  return createFalClient({ credentials: apiKey, fetch: sendingOnce(send), retry: { maxRetries: 0 } }).queue;
}

const nobodyWaits = () => new ProviderError("job_ended", "Nobody waits for the picture any more");

async function wait(ms: number, signal: AbortSignal): Promise<void> {
  try {
    await sleep(ms, undefined, { signal });
  } catch {
    throw nobodyWaits();
  }
}

/** A read costs nothing and the picture may be paid for, so one bad read is not the end of it. */
async function readTwice<T>(
  read: (abortSignal: AbortSignal) => Promise<T>,
  { isFinal, pollMs, signal }: { isFinal: (error: unknown) => boolean; pollMs: number; signal: AbortSignal },
): Promise<T> {
  const readOnce = () => read(AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]));
  try {
    return await readOnce();
  } catch (error) {
    if (signal.aborted) throw nobodyWaits();
    if (isFinal(error)) throw error;
  }
  await wait(pollMs, signal);
  try {
    return await readOnce();
  } catch (error) {
    throw signal.aborted ? nobodyWaits() : error;
  }
}

/** Reading the result of a request that failed answers with its own failure: it is over. */
const isVerdict = (error: unknown) =>
  error instanceof ProviderError && (error.code === "provider_refused" || error.code === "provider_error");

const noPicture = () => new ProviderError("invalid_output", "The picture service's answer holds no picture");

function toDrawn(data: unknown, requestId: string): Drawn {
  // First, so that a flagged answer is a refusal whatever else is wrong with it.
  if (isFlagged(data)) throw new ProviderError("provider_refused", "The picture service marked its picture as unsafe");
  const result = resultSchema.safeParse(data);
  if (!result.success) throw noPicture();
  const { images, usage } = result.data;
  if (images.length === 0) throw new ProviderError("provider_refused", "The picture service made no picture");
  const image = imageSchema.safeParse(images[0]);
  if (!image.success) throw noPicture();
  const { url, content_type: mimeType, width, height } = image.data;
  const size = width && height ? { width, height } : { width: null, height: null };
  return { picture: { url, mimeType, ...size }, requestId, costUsd: usage?.cost ?? null };
}

/** The key is read and the client made on the first call, so building an adapter needs neither. */
export function createDraw(options: { apiKey: () => string | null; fetch?: typeof fetch; pollMs?: number }): Draw {
  const { pollMs = 2000 } = options;
  let queue: QueueClient | undefined;

  function getQueue(): QueueClient {
    if (queue) return queue;
    const apiKey = options.apiKey();
    if (!apiKey) throw new ProviderError("provider_error", "FAL_KEY is not set");
    return (queue = openQueue(apiKey, options.fetch ?? fetch));
  }

  /**
   * It gets no signal: once it is sent the picture may be paid for, and only its id lets us cancel.
   * So a caller that must be free on time races it (`withinTime`).
   */
  async function submit(opened: QueueClient, endpoint: string, input: Record<string, unknown>): Promise<string> {
    const answer = await opened.submit(endpoint, {
      input,
      headers: { "x-fal-store-io": "0" },
      storageSettings: { expiresIn: KEEP_FILE_SECONDS },
    });
    const submitted = submittedSchema.safeParse(answer);
    if (!submitted.success) throw new ProviderError("invalid_output", "The picture service gave no request id");
    return submitted.data.request_id;
  }

  /** Asked once. It may well fail, most often because the picture is done, and then nothing is left to do. */
  async function cancel(opened: QueueClient, endpoint: string, requestId: string): Promise<void> {
    try {
      await opened.cancel(endpoint, { requestId, abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      // The error the caller gets is the one that led here.
    }
  }

  /** What the service answers once the request is completed, whatever it is. */
  async function waitForResult(
    opened: QueueClient,
    { endpoint, requestId, signal }: { endpoint: string; requestId: string; signal: AbortSignal },
  ): Promise<unknown> {
    let isCompleted = false;
    try {
      if (signal.aborted) throw nobodyWaits();
      for (;;) {
        const status = await readTwice((abortSignal) => opened.status(endpoint, { requestId, abortSignal }), {
          isFinal: () => false,
          pollMs,
          signal,
        });
        isCompleted = completedSchema.safeParse(status).success;
        if (isCompleted) break;
        await wait(pollMs, signal);
      }
      const result = await readTwice((abortSignal) => opened.result(endpoint, { requestId, abortSignal }), {
        isFinal: isVerdict,
        pollMs,
        signal,
      });
      return result.data;
    } catch (error) {
      const isOver = isCompleted && isVerdict(error);
      if (!isOver) await cancel(opened, endpoint, requestId);
      throw error;
    }
  }

  return async ({ endpoint, input, signal }) => {
    const opened = getQueue();
    if (signal.aborted) throw nobodyWaits();
    try {
      const requestId = await submit(opened, endpoint, input);
      return toDrawn(await waitForResult(opened, { endpoint, requestId, signal }), requestId);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      // The package's own complaint about a request. Its words can hold what we sent.
      throw new ProviderError("provider_error", "The picture request could not be sent");
    }
  };
}
