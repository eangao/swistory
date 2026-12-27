import type { BookShown } from "./book-shown";

// Every read of a book signs new addresses for its pictures. A picture that has not changed keeps the
// one it has, or the browser would load it again at each read.

/** An address works for 60 minutes. */
export const KEEP_MS = 50 * 60 * 1000;

type File = { key: string; url: string };

export function createKeeper(): { keep(shown: BookShown, now: number): BookShown; forget(key: string): void } {
  const kept = new Map<string, { url: string; since: number }>();

  return {
    keep(shown, now) {
      const same = <T extends File>(file: T): T => {
        const old = kept.get(file.key);
        if (old && now - old.since < KEEP_MS) return { ...file, url: old.url };
        kept.set(file.key, { url: file.url, since: now });
        return file;
      };
      const maybe = <T extends File>(file: T | null) => file && same(file);

      const { book, making } = shown;
      return {
        ...shown,
        book: {
          ...book,
          cover: { ...book.cover, art: maybe(book.cover.art), titled: maybe(book.cover.titled) },
          characters: book.characters.map((each) => ({ ...each, reference: maybe(each.reference) })),
          pages: book.pages.map((page) => ({
            ...page,
            picture: maybe(page.picture),
            narrations: page.narrations.map((each) => ({ ...each, audio: same(each.audio) })),
          })),
        },
        making: making && {
          ...making,
          cover: { ...making.cover, picture: maybe(making.cover.picture) },
          pages: making.pages.map((page) => ({ ...page, picture: maybe(page.picture) })),
        },
      };
    },
    /** The next read's address is taken for this one. */
    forget: (key) => void kept.delete(key),
  };
}
