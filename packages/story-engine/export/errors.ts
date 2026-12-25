export type DownloadErrorCode =
  | "not_approved"
  | "no_such_page"
  | "missing_file"
  | "unreadable_file"
  | "store_unavailable";

const MESSAGES: Record<DownloadErrorCode, (part: string | null) => string> = {
  not_approved: () => "This book is not approved",
  no_such_page: (part) => `There is no ${part}`,
  missing_file: (part) => `The picture for ${part} is missing`,
  unreadable_file: (part) => `The picture for ${part} cannot be read`,
  store_unavailable: (part) => `The picture for ${part} could not be fetched`,
};

/**
 * Why a download could not be made. `part` is what a grown-up knows it by, such as "page 3" or "the cover".
 * It never carries a cause: what a store or a decoder says can hold a file key or an address.
 */
export class DownloadError extends Error {
  readonly code: DownloadErrorCode;
  readonly part: string | null;

  constructor(code: DownloadErrorCode, part: string | null) {
    super(MESSAGES[code](part));
    this.name = "DownloadError";
    this.code = code;
    this.part = part;
  }
}
