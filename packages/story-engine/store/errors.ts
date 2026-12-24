/**
 * - `not_found`: there is no such book, page, or character.
 * - `not_ready`: a part has no ready picture, is not approved, or is not written yet.
 * - `changed`: the part is no longer what the adult was looking at. Show it again.
 * - `not_allowed`: the book cannot do that in its state or its kind.
 */
export type BookStoreErrorCode = "not_found" | "not_ready" | "changed" | "not_allowed";

export class BookStoreError extends Error {
  override readonly name = "BookStoreError";

  constructor(
    readonly code: BookStoreErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new BookStoreError("not_found", `There is no such ${what}`);
