import type { Book } from "../contract";
import { sampleBook } from "../sample/book";
import { checkApproved } from "./approved";
import { DownloadError } from "./errors";

const thrownBy = (book: unknown): DownloadError => {
  try {
    checkApproved(book);
  } catch (error) {
    return error as DownloadError;
  }
  throw new Error("The book was let through");
};

/** The sample with one part changed. */
const changed = (change: (book: Book) => void) => {
  const book = structuredClone(sampleBook) as Book;
  change(book);
  return book;
};

describe("checkApproved", () => {
  it("gives back an approved book", () => {
    expect(checkApproved(sampleBook)).toEqual(sampleBook);
  });

  it.each([
    ["a book still in review", changed((book) => (book.state = "in_review"))],
    ["a page not approved", changed((book) => (book.pages[2]!.approved = false))],
    ["a cover not approved", changed((book) => (book.cover.approved = false))],
    ["a page with no picture", changed((book) => (book.pages[2]!.picture = null))],
    ["no book", null],
  ])("refuses %s, and says nothing from the book", (_name, book) => {
    const error = thrownBy(book);
    expect(error).toBeInstanceOf(DownloadError);
    expect(error).toMatchObject({ code: "not_approved", part: null, message: "This book is not approved" });
    expect(error.cause).toBeUndefined();
  });
});
