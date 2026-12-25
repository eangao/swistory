import type { BookState, StoryKind } from "@swistory/shared/db/values";

export type BookFilter = "all" | "bible" | "character" | "unfinished";

/** The chips on My books, in their order. Each is a link, so a filter works with no script. */
export const BOOK_FILTERS = [
  { filter: "all", label: "All books", href: "/books" },
  { filter: "bible", label: "Bible stories", href: "/books?show=bible" },
  { filter: "character", label: "Character-building", href: "/books?show=character" },
  { filter: "unfinished", label: "Not finished", href: "/books?show=unfinished" },
] as const satisfies readonly { filter: BookFilter; label: string; href: string }[];

/** The filter `?show=` asks for. It comes from an address, so anything else is all. */
export const readFilter = (show: unknown): BookFilter =>
  BOOK_FILTERS.find(({ filter }) => filter === show)?.filter ?? "all";

export function inFilter(filter: BookFilter, book: { kind: StoryKind; state: BookState }): boolean {
  if (filter === "all") return true;
  if (filter === "unfinished") return book.state !== "approved";
  return book.kind === filter;
}
