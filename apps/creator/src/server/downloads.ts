import "server-only";
import { z } from "zod";
import { getDb } from "@swistory/shared/db";
import type { ApprovedBook } from "@swistory/story-engine/contract";
import {
  DownloadError,
  makeBookPdf,
  makeCoverPicture,
  makePagePicture,
  type Download,
} from "@swistory/story-engine/export";
import { getBook } from "@swistory/story-engine/store";
import type { Part } from "@/lib/downloads";
import { bookFiles } from "./book-files";
import { errorCodes } from "./gate";

// One download of a book, as the answer to a request. Who is asking is the route's to check.

const PIECE_BYTES = 64 * 1024;

const question = z.discriminatedUnion("part", [
  z.object({ part: z.enum(["book", "cover", "cover-art"]) }),
  z.object({
    part: z.literal("page"),
    page: z
      .string()
      .regex(/^[1-9]\d?$/)
      .transform(Number),
  }),
]);

/** A header holds ASCII only, so the name is also given whole, encoded as RFC 5987 says. */
export function attachment(fileName: string): string {
  const plain = fileName
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^ -~]|["\\]/gu, "_");
  const whole = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${whole}`;
}

/** The hosting refuses a big answer given at once, so it goes piece by piece, each as it is asked for. */
export function piecesOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      controller.enqueue(bytes.subarray(sent, sent + PIECE_BYTES));
      sent += PIECE_BYTES;
      if (sent >= bytes.length) controller.close();
    },
  });
}

/** Nothing of a book is to be kept by a browser or anything between, and a failure neither. */
const PRIVATE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

const refusal = (status: number, message: string) => Response.json({ message }, { status, headers: PRIVATE });

function make(book: ApprovedBook, part: Part): Promise<Download> {
  const files = bookFiles();
  switch (part.part) {
    case "book":
      return makeBookPdf(book, files);
    case "page":
      return makePagePicture(book, files, part.page);
    default:
      return makeCoverPicture(book, files, { withTitle: part.part === "cover" });
  }
}

function failure(error: unknown): Response {
  if (error instanceof DownloadError) {
    if (error.code === "not_approved") return refusal(403, error.message);
    if (error.code === "no_such_page") return refusal(404, error.message);
  }
  const known = error instanceof DownloadError ? error : null;
  console.error("A download failed:", known?.code ?? errorCodes(error)[0] ?? "unknown");
  if (!known) return refusal(500, "The download could not be made. Try again.");
  const status = known.code === "unreadable_file" ? 500 : 502;
  return refusal(status, `The picture for ${known.part} could not be fetched. Try again.`);
}

/** The file that was asked for, of a book of this account, or why there is none. */
export async function answerDownload(accountId: string, bookId: string, asked: URLSearchParams): Promise<Response> {
  const part = question.safeParse(Object.fromEntries(asked));
  if (!part.success) return refusal(400, "We could not tell what to download.");

  try {
    // A bad id names no book.
    const book = await getBook(getDb(), bookId, { ownerId: accountId });
    if (!book) return refusal(404, "We could not find that book.");
    if (book.state !== "approved") return refusal(403, "This book is not approved");
    // The export checks every page and the cover of this same read for itself, before it reads a
    // file. A later change stores new files, so none of them can take the place of one approved.
    const { bytes, mimeType, fileName } = await make(book as ApprovedBook, part.data);
    return new Response(piecesOf(bytes), {
      headers: { ...PRIVATE, "Content-Type": mimeType, "Content-Disposition": attachment(fileName) },
    });
  } catch (error) {
    return failure(error);
  }
}
