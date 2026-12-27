// What can be downloaded of a book, and where each file is asked for. Safe in a browser.

export type Part = { part: "book" | "cover" | "cover-art" } | { part: "page"; page: number };

/** The route under the book: app/(creator)/books/[bookId]/download/route.ts. */
export function downloadAddress(bookId: string, part: Part): string {
  const question = new URLSearchParams({ part: part.part, ...("page" in part && { page: String(part.page) }) });
  return `/books/${bookId}/download?${question}`;
}
