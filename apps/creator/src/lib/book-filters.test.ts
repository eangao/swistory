import type { BookState, StoryKind } from "@swistory/shared/db/values";
import { BOOK_FILTERS, inFilter, readFilter } from "./book-filters";

const book = (kind: StoryKind, state: BookState) => ({ kind, state });

describe("the filters on My books", () => {
  it("are the four in the design, each with its address", () => {
    expect(BOOK_FILTERS.map(({ label, href }) => [label, href])).toEqual([
      ["All books", "/books"],
      ["Bible stories", "/books?show=bible"],
      ["Character-building", "/books?show=character"],
      ["Not finished", "/books?show=unfinished"],
    ]);
  });

  it("reads ?show=, and anything else is all", () => {
    for (const show of ["bible", "character", "unfinished"]) expect(readFilter(show)).toBe(show);
    for (const show of [undefined, "", "all", "Bible", "toString", ["bible", "character"]]) {
      expect(readFilter(show)).toBe("all");
    }
  });

  it("calls every state but approved not finished", () => {
    const states: BookState[] = ["draft", "making", "failed", "in_review", "approved"];

    expect(states.filter((state) => inFilter("unfinished", book("bible", state)))).toEqual(states.slice(0, 4));
  });

  it("tells the two kinds apart, and keeps every book under all", () => {
    const books = [book("bible", "approved"), book("character", "draft")];

    expect(books.filter((each) => inFilter("bible", each))).toEqual([books[0]]);
    expect(books.filter((each) => inFilter("character", each))).toEqual([books[1]]);
    expect(books.filter((each) => inFilter("all", each))).toEqual(books);
  });
});
