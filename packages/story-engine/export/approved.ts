import { approvedBook, type ApprovedBook } from "../contract";
import { DownloadError } from "./errors";

/** Every download starts here: a child never sees anything that no adult approved. */
export function checkApproved(book: unknown): ApprovedBook {
  const checked = approvedBook.safeParse(book);
  if (!checked.success) throw new DownloadError("not_approved", null);
  return checked.data;
}
