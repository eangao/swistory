import type { FileRef, MadeFile } from "../contract";
import { readMadeFile } from "../providers";
import { bookFileKey } from "../store";
import { callProvider, PartFailed, withTries, type PartContext } from "./call";
import type { RunDeps } from "./deps";
import { codeOf } from "./failures";

// From what a provider made to a file in the store. A picture gets there only through its safety check.

/** Draws, checks, reads, and stores. A picture found unsafe is drawn once more, and is never stored. */
export async function drawPicture(ctx: PartContext, name: string, draw: () => Promise<MadeFile>): Promise<FileRef> {
  for (let drawn = 1; drawn <= 2; drawn++) {
    const made = await draw();
    const picture = { url: made.url, mimeType: made.mimeType };
    const { safe } = await withTries(ctx, "picture_check.check", () =>
      callProvider(ctx, "picture_check", "check", { picture }),
    );
    if (safe) return keepFile(ctx, name, made, "image");
  }
  throw new PartFailed("blocked", "picture_blocked", "picture_check.check");
}

/** Puts a made file in the store under the book's own key. A picture comes here only from `drawPicture`. */
export async function keepFile(
  ctx: PartContext,
  name: string,
  made: MadeFile,
  type: "image" | "audio",
): Promise<FileRef> {
  const { deps, job, signal } = ctx;
  const { mimeType, width, height } = made;
  const key = keyFor(job.bookId, name, mimeType, type);
  const bytes = await withTries(ctx, "readMadeFile", () => readMadeFile(made, { signal }));
  const file = { key, mimeType, width, height };
  try {
    await deps.files.put(key, bytes, mimeType);
  } catch (error) {
    // The store may have kept it and only failed to say so.
    await removeFiles(deps, job.id, [file]);
    throw error;
  }
  return file;
}

/** A file of a type no book has is the provider's failure, not ours. */
function keyFor(bookId: string, name: string, mimeType: string, type: "image" | "audio"): string {
  try {
    if (mimeType.startsWith(`${type}/`)) return bookFileKey(bookId, name, mimeType);
  } catch {
    // The same answer, below.
  }
  throw new PartFailed("failed", "provider_problem", "bookFileKey");
}

/** Never throws: a file left behind does no harm to the book. */
export async function removeFiles(
  { files: store, log }: Pick<RunDeps, "files" | "log">,
  jobId: string,
  files: FileRef[],
): Promise<void> {
  for (const { key } of files) {
    try {
      await store.remove(key);
    } catch (error) {
      log("remove_failed", { jobId, key, code: codeOf(error) });
    }
  }
}
