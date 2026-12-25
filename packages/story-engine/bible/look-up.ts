import type { Translation } from "../contract";
import { type BookId, bookById } from "./books";
import { type ParsedReference, type ParseReason, parseReference, type Passage, verseName } from "./parse-reference";
import { loadBook } from "./text/load";
import verseCounts from "./text/verse-counts.json";

export type Reason =
  | ParseReason
  | "no_such_chapter"
  | "no_such_verse"
  | "absent_here"
  | "not_a_closing_verse";

export type PassageAnswer =
  | {
      found: true;
      /** The tidy form. */
      reference: string;
      translation: Translation;
      /** The words, no verse numbers. */
      text: string;
      verses: { book: string; chapter: number; verse: number; text: string }[];
      /** Verses skipped, such as "Acts 8:37". */
      absent: string[];
      /** "NIV" when the reference named one; never WEB or KJV. */
      otherVersion: string | null;
    }
  | { found: false; reason: Reason; otherVersion: string | null };

/** The contract's limit for a passage's words, written here so that looking one up does not bring Zod. */
export const MAX_PASSAGE_TEXT = 50_000;

// `chapters`: how many verse numbers each chapter has in either Bible. `absent`: those with no words.
const counts: {
  chapters: Record<BookId, number[]>;
  absent: Record<Translation, Partial<Record<BookId, Record<string, number[]>>>>;
} = verseCounts;

type Where = "ours" | "extra" | "nowhere";
type Readable = Extract<ParsedReference, { readable: true }>;

/** Places in Catholic or Orthodox Bibles inside a book of the 66. No verse: the whole chapter. */
function isExtra(book: BookId, chapter: number, verse: number | null): boolean {
  if (verse === 0) return false;
  if (book === "PSA") return chapter === 151;
  if (book === "EST") return (chapter >= 11 && chapter <= 16) || (chapter === 10 && verse !== null && verse >= 4);
  if (book !== "DAN") return false;
  return chapter === 13 || chapter === 14 || (chapter === 3 && verse !== null && verse >= 31 && verse <= 100);
}

function whereIs(book: BookId, chapter: number, verse: number | null): Where {
  const count = counts.chapters[book][chapter - 1];
  if (count !== undefined && (verse === null || (verse >= 1 && verse <= count))) return "ours";
  return isExtra(book, chapter, verse) ? "extra" : "nowhere";
}

/** Why a passage is not in our Bibles, or null. An end that is nowhere decides before an extra one. */
function whyNot({ book, from, to }: Passage): Reason | null {
  const ends = [from, to].flatMap((end) => (end ? [{ ...end, where: whereIs(book, end.chapter, end.verse) }] : []));
  const nowhere = ends.find((end) => end.where === "nowhere");
  if (nowhere) return counts.chapters[book][nowhere.chapter - 1] === undefined ? "no_such_chapter" : "no_such_verse";
  return ends.some((end) => end.where === "extra") ? "not_in_our_bibles" : null;
}

type Verse = { chapter: number; verse: number; absent: boolean };

/** Every verse number a real passage asks for. */
function versesOf({ book, from, to }: Passage, translation: Translation): Verse[] {
  const chapters = counts.chapters[book];
  const first = from?.chapter ?? 1;
  const last = to?.chapter ?? chapters.length;
  const verses: Verse[] = [];
  for (let chapter = first; chapter <= last; chapter++) {
    const start = (chapter === first ? from?.verse : null) ?? 1;
    const end = (chapter === last ? to?.verse : null) ?? chapters[chapter - 1]!;
    const absent = counts.absent[translation][book]?.[chapter] ?? [];
    for (let verse = start; verse <= end; verse++) verses.push({ chapter, verse, absent: absent.includes(verse) });
  }
  return verses;
}

async function answer(parsed: Readable, translation: Translation, closing: boolean): Promise<PassageAnswer> {
  const { reference, passages, otherVersion } = parsed;
  const refuse = (reason: Reason): PassageAnswer => ({ found: false, reason, otherVersion });

  for (const passage of passages) {
    const reason = whyNot(passage);
    if (reason) return refuse(reason);
  }
  const asked = passages.map((passage) => ({ book: passage.book, verses: versesOf(passage, translation) }));
  const all = asked.flatMap(({ verses }) => verses);
  if (closing && (passages.length > 1 || all.length > 3)) return refuse("not_a_closing_verse");
  if (all.every((verse) => verse.absent)) return refuse("absent_here");

  let text = "";
  const found: Extract<PassageAnswer, { found: true }>["verses"] = [];
  const absent: string[] = [];
  // One book at a time, so that a list of whole books never loads a whole Bible.
  for (const { book, verses } of asked) {
    const { default: chapters } = await loadBook[translation][book]();
    const { name } = bookById(book);
    const words: string[] = [];
    for (const { chapter, verse, absent: isAbsent } of verses) {
      if (isAbsent) {
        absent.push(verseName(book, chapter, verse));
        continue;
      }
      const written = chapters[chapter - 1]?.[verse - 1];
      if (!written) throw new Error(`No words for ${verseName(book, chapter, verse)} (${translation})`);
      words.push(written);
      found.push({ book: name, chapter, verse, text: written });
    }
    if (words.length) text += `${text ? "\n\n" : ""}${words.join(" ")}`;
    if (text.length > MAX_PASSAGE_TEXT) return refuse("too_long");
  }
  return { found: true, reference, translation, text, verses: found, absent, otherVersion };
}

async function lookUp(reference: string, translation: Translation, closing: boolean): Promise<PassageAnswer> {
  if (!Object.hasOwn(loadBook, translation)) throw new Error(`No translation ${translation}`);
  const parsed = parseReference(reference);
  if (!parsed.readable) return { found: false, reason: parsed.reason, otherVersion: parsed.otherVersion };
  return answer(parsed, translation, closing);
}

/** The words of a written reference. A bad reference is an answer, never a throw. */
export function lookUpPassage(reference: string, translation: Translation): Promise<PassageAnswer> {
  return lookUp(reference, translation, false);
}

/** The same, for the verse on a book's end page: one to three verses next to each other. */
export function lookUpClosingVerse(reference: string, translation: Translation): Promise<PassageAnswer> {
  return lookUp(reference, translation, true);
}
