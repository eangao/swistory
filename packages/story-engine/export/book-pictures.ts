import type { FileStore } from "@swistory/shared/storage";
import type { ApprovedBook } from "../contract";
import { checkApproved } from "./approved";
import { coverPictureOf, type Download } from "./book-pdf";
import { DownloadError } from "./errors";
import { downloadName } from "./file-name";
import { PNG, readPicture, toPng } from "./pictures";

const download = (book: ApprovedBook, part: string, bytes: Uint8Array): Download => ({
  bytes,
  mimeType: PNG,
  fileName: downloadName(book.title, part, "png"),
});

/** The cover as one picture: the art alone, or with the title as the PDF has it. */
export async function makeCoverPicture(
  book: ApprovedBook,
  files: FileStore,
  { withTitle }: { withTitle: boolean },
): Promise<Download> {
  const approved = checkApproved(book);
  if (withTitle) return download(approved, "cover", (await coverPictureOf(approved, files)).bytes);
  const art = await readPicture(files, approved.cover.art, "the cover");
  return download(approved, "cover without title", await toPng(art));
}

/** One story page's picture. */
export async function makePagePicture(book: ApprovedBook, files: FileStore, pageNumber: number): Promise<Download> {
  const approved = checkApproved(book);
  const part = `page ${pageNumber}`;
  const page = approved.pages.find((each) => each.pageNumber === pageNumber);
  if (!page) throw new DownloadError("no_such_page", part);
  return download(approved, part, await toPng(await readPicture(files, page.picture, part)));
}
