import { type BibleBook, bookById, type BookId, findBook } from "./books";
import { takeVersionOff } from "./versions";

export type Place = { chapter: number; verse: number | null };
/** One unbroken run. No chapter: the whole book. No verse: whole chapters. Both ends always have the same shape. */
export type Passage = { book: BookId; from: Place | null; to: Place | null };
export type ParseReason = "unreadable" | "no_such_book" | "not_in_our_bibles" | "too_long";
export type ParsedReference =
  | { readable: true; reference: string; passages: Passage[]; otherVersion: string | null }
  | { readable: false; reason: ParseReason; otherVersion: string | null };

/** The contract's limit for a reference, written here so that reading one does not bring Zod. */
export const MAX_REFERENCE = 120;

// "1 Sam " and "15:3": a name is an optional number, a letter, and everything up to the next digit.
const NAME_THEN_NUMBERS = /^((?:[1-4](?:st|nd|rd|th)? ?)?\p{L}[^0-9]*)(.*)$/u;
// What a book that does not exist can be made of. Anything else is not a name at all.
const PLAIN_NAME = /^(?:[1-4](?:st|nd|rd|th)? ?)?[\p{L}' .]+$/u;
// Six digits at most, so a huge number is never read as 1e+30.
const RANGE = /^(\d{1,6})(?::(\d{1,6}))?(?:-(\d{1,6})(?::(\d{1,6}))?)?$/;

type Verses = Passage & { from: { verse: number }; to: { verse: number } };

const hasVerses = (passage: Passage): passage is Verses =>
  passage.from !== null && passage.from.verse !== null && passage.to !== null && passage.to.verse !== null;

/** Verses of one chapter: what a comma list is made of. */
const inOneChapter = (passage: Passage): passage is Verses =>
  hasVerses(passage) && passage.from.chapter === passage.to.chapter;

/** One "chapter:verse-chapter:verse", or any shorter form of it. Null when it is none. */
function readRange(written: string, book: BibleBook): Passage | null {
  const found = RANGE.exec(written);
  if (!found) return null;
  const [first, firstVerse, last, lastVerse] = found.slice(1).map((n) => (n === undefined ? null : Number(n)));
  let from: Place;
  let to: Place;
  if (firstVerse != null) {
    from = { chapter: first!, verse: firstVerse };
    if (last == null) to = { ...from };
    else if (lastVerse == null) to = { chapter: first!, verse: last };
    else to = { chapter: last, verse: lastVerse };
  } else if (lastVerse != null) {
    return null; // "6-9:17"
  } else if (book.oneChapter) {
    from = { chapter: 1, verse: first! };
    to = { chapter: 1, verse: last ?? first! };
  } else {
    from = { chapter: first!, verse: null };
    to = { chapter: last ?? first!, verse: null };
  }
  const backwards = to.chapter < from.chapter || (to.chapter === from.chapter && (to.verse ?? 0) < (from.verse ?? 0));
  return backwards ? null : { book: book.id, from, to };
}

/** The numbers after a book: one range, then more verses of the same chapter after commas. */
function readNumbers(written: string, book: BibleBook): Passage[] | null {
  const [head = "", ...more] = written.replace(/ ?([-–:,]) ?/g, "$1").replaceAll("–", "-").split(",");
  let previous = readRange(head, book);
  if (!previous) return null;
  const passages = [previous];
  for (const item of more) {
    if (!inOneChapter(previous) || item.includes(":")) return null;
    const next: Passage | null = readRange(`${previous.from.chapter}:${item}`, book);
    // The list goes up and never repeats.
    if (!next || !inOneChapter(next) || next.from.verse <= previous.to.verse) return null;
    passages.push(next);
    previous = next;
  }
  return passages;
}

/**
 * Whether to say there is no such book: only for a name and numbers that read as a reference, and
 * never when a real book is among the name's words, as in "Tobit chapter 4" or "See John 3:16".
 */
function namesNoBook(name: string, numbers: string): boolean {
  // Any book of many chapters will do: it only asks whether these are the numbers of a reference.
  if (!PLAIN_NAME.test(name) || readNumbers(numbers, bookById("GEN")) === null) return false;
  // A number and one word, such as "3 Samuel", is a book's name and not a phrase holding one.
  if (/^[1-4](?:st|nd|rd|th)? ?\S+$/.test(name)) return true;
  const words = name.split(" ");
  return words.length === 1 || !words.some((word) => word.length > 2 && findBook(word).kind !== "unknown");
}

/** The passages of one part between semicolons, or why it has none. */
function readPart(part: string, before: BibleBook | null): { book: BibleBook; passages: Passage[] } | ParseReason {
  const named = NAME_THEN_NUMBERS.exec(part);
  let book = before;
  let numbers = part;
  if (named) {
    const name = (named[1] ?? "").trim();
    numbers = named[2] ?? "";
    const found = findBook(name);
    if (found.kind === "extra") return "not_in_our_bibles";
    if (found.kind === "unclear") return "unreadable";
    // With no numbers it is just words, such as "the lost sheep".
    if (found.kind === "unknown") return namesNoBook(name, numbers) ? "no_such_book" : "unreadable";
    book = found.book;
  }
  if (!book) return "unreadable";
  if (named && !numbers) return { book, passages: [{ book: book.id, from: null, to: null }] };
  const passages = readNumbers(numbers, book);
  return passages ? { book, passages } : "unreadable";
}

/** Adds a passage, making one run of two that touch by their numbers alone. */
function add(passages: Passage[], next: Passage): void {
  const last = passages.at(-1);
  if (last && last.book === next.book && last.to && next.from) {
    const sameChapter = next.from.chapter === last.to.chapter;
    const touches =
      last.to.verse === null
        ? next.from.verse === null && next.from.chapter === last.to.chapter + 1
        : sameChapter && next.from.verse === last.to.verse + 1;
    if (touches) {
      passages[passages.length - 1] = { book: last.book, from: last.from, to: next.to };
      return;
    }
  }
  passages.push(next);
}

const range = (from: number, to: number) => (from === to ? `${from}` : `${from}-${to}`);

/** The numbers of a passage in the tidy form; nothing for a whole book. */
function numbersOf(passage: Passage): string {
  const { from, to } = passage;
  if (!from || !to) return "";
  if (from.verse === null || to.verse === null) return range(from.chapter, to.chapter);
  if (from.chapter !== to.chapter) return `${from.chapter}:${from.verse}-${to.chapter}:${to.verse}`;
  const verses = range(from.verse, to.verse);
  // A book of one chapter is written by its verses alone.
  return bookById(passage.book).oneChapter && from.chapter === 1 ? verses : `${from.chapter}:${verses}`;
}

function nameOf({ book, from, to }: Passage): string {
  if (book !== "PSA") return bookById(book).name;
  return from && from.chapter === to?.chapter ? "Psalm" : "Psalms";
}

function write(passages: Passage[]): string {
  let tidy = "";
  let previous: Passage | undefined;
  for (const passage of passages) {
    const numbers = numbersOf(passage);
    if (!previous || previous.book !== passage.book || !numbers) {
      tidy += `${previous ? "; " : ""}${nameOf(passage)}${numbers ? ` ${numbers}` : ""}`;
    } else if (
      inOneChapter(previous) &&
      inOneChapter(passage) &&
      previous.from.chapter === passage.from.chapter &&
      passage.from.verse > previous.to.verse
    ) {
      tidy += `, ${range(passage.from.verse, passage.to.verse)}`;
    } else {
      tidy += `; ${numbers}`;
    }
    previous = passage;
  }
  return tidy;
}

/** One verse in the tidy form, such as "Acts 8:37", "Jude 3", or "Psalm 23:1". */
export function verseName(book: BookId, chapter: number, verse: number): string {
  const place = { chapter, verse };
  return write([{ book, from: place, to: place }]);
}

/**
 * Reads a reference with only the book list. It does not know how many chapters or verses a book has:
 * whether the passages are real is the lookup's to say.
 */
export function parseReference(reference: string): ParsedReference {
  const { rest, otherVersion } = takeVersionOff(reference);
  const passages: Passage[] = [];
  let book: BibleBook | null = null;
  for (const part of rest.split(";")) {
    const read = readPart(part.trim(), book);
    if (typeof read === "string") return { readable: false, reason: read, otherVersion };
    book = read.book;
    for (const passage of read.passages) add(passages, passage);
  }
  const tidy = write(passages);
  if (tidy.length > MAX_REFERENCE) return { readable: false, reason: "too_long", otherVersion };
  return { readable: true, reference: tidy, passages, otherVersion };
}
