import type { BookView } from "@swistory/story-engine/contract";
import { fileAt, shownBook } from "@/testing/shown";
import type { BookShown } from "./book-shown";
import { createKeeper } from "./keep-addresses";

const MINUTE = 60_000;

const at = (time: number, key = "page-1") =>
  shownBook({
    time,
    book: {
      characters: [{ id: "c", name: "Sam", description: "A shepherd", reference: fileAt("sam", time) }] as unknown as BookView["characters"],
    },
    making: {
      cover: { state: "ready", picture: { key: "cover-art", url: fileAt("cover-art", time).url } },
      pages: [
        { pageNumber: 1, state: "ready", picture: { key, url: fileAt(key, time).url } },
        { pageNumber: 2, state: "drawing", picture: null },
      ],
    },
  });

/** Every address in what is shown. */
const urls = (shown: BookShown) => [...JSON.stringify(shown).matchAll(/"url":"([^"]+)"/g)].map((match) => match[1]!);

describe("keeping a picture's address", () => {
  it("keeps every address in the book and in the making for 50 minutes", () => {
    const { keep } = createKeeper();
    const first = keep(at(1), 0);

    expect(first).toEqual(at(1));
    // Art, title, a character, two pages, two voices, and the job's cover and page.
    expect(urls(first)).toHaveLength(9);
    expect(keep(at(2), 50 * MINUTE - 1)).toEqual(at(1));
  });

  it("takes the newest at 50 minutes, and keeps that one", () => {
    const { keep } = createKeeper();
    keep(at(1), 0);

    expect(keep(at(2), 50 * MINUTE)).toEqual(at(2));
    expect(keep(at(3), 99 * MINUTE)).toEqual(at(2));
  });

  it("gives a new picture its own address", () => {
    const { keep } = createKeeper();
    keep(at(1), 0);

    expect(keep(at(2, "page-1b"), MINUTE).making!.pages[0]!.picture).toEqual({
      key: "page-1b",
      url: fileAt("page-1b", 2).url,
    });
  });

  it("takes a new address for a key it was told to forget, and for no other", () => {
    const { keep, forget } = createKeeper();
    keep(at(1), 0);
    forget("page-1");
    const next = keep(at(2), MINUTE);

    expect(next.book.pages[0]!.picture!.url).toBe(fileAt("page-1", 2).url);
    expect(next.making!.pages[0]!.picture!.url).toBe(fileAt("page-1", 2).url);
    expect(next.book.pages[1]!.picture!.url).toBe(fileAt("page-2", 1).url);
  });

  it("leaves what it was given as it was, and what has no picture without one", () => {
    const { keep } = createKeeper();
    keep(at(1), 0);
    const given = shownBook({ time: 2, cover: { art: null, titled: null } });
    const before = structuredClone(given);

    expect(keep(given, MINUTE).book.cover).toMatchObject({ art: null, titled: null });
    expect(given).toEqual(before);
  });
});
