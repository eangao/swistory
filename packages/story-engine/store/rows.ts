import type { Db } from "@swistory/shared/db";
import { books, characters, narrations, pages } from "@swistory/shared/db/schema";
import { asc, type SQL } from "drizzle-orm";
import type { Book, Character, Cover, FileRef, Narration, Page, TapTarget } from "../contract";
import { readFile } from "./files";
import { hashWords } from "./hash";

// The only place rows become a book.

export type BookRow = typeof books.$inferSelect;
export type PageRow = typeof pages.$inferSelect;
type CharacterRow = typeof characters.$inferSelect;
type NarrationRow = typeof narrations.$inferSelect;
export type WholeBookRow = BookRow & {
  characters: CharacterRow[];
  pages: (PageRow & { narrations: NarrationRow[] })[];
};

/** A whole book in one statement, so it is one moment of the book even while a job writes it. */
export const findWholeBook = (db: Db, where: SQL | undefined): Promise<WholeBookRow | undefined> =>
  db.query.books.findFirst({
    where,
    with: {
      characters: { orderBy: asc(characters.position) },
      pages: {
        orderBy: asc(pages.pageNumber),
        with: { narrations: { orderBy: asc(narrations.voiceId) } },
      },
    },
  });

export const toCover = (row: BookRow): Cover => ({
  illustrationPrompt: row.coverIllustrationPrompt,
  art: readFile(row, "coverArt"),
  artState: row.coverArtState,
  titled: readFile(row, "coverTitled"),
  titlePosition: row.coverTitlePosition,
  showReference: row.coverShowReference,
  approved: row.coverApprovedAt !== null,
});

const toCharacter = (row: CharacterRow): Character => ({
  id: row.id,
  position: row.position,
  name: row.name,
  description: row.description,
  reference: readFile(row, "reference"),
  referenceState: row.referenceState,
});

export const audioOf = (row: NarrationRow): FileRef => ({
  key: row.audioKey,
  mimeType: row.audioMimeType,
  width: row.audioWidth,
  height: row.audioHeight,
});

const toNarration = (row: NarrationRow, wordsNow: string): Narration => ({
  voiceId: row.voiceId,
  audio: audioOf(row),
  durationMs: row.durationMs,
  words: row.words,
  stale: row.textHash !== wordsNow,
});

export function toTapTarget({ tapLabel: label, tapObject: object, tapX: x, tapY: y, tapRadius: radius }: PageRow): TapTarget {
  return { label, object, spot: x === null || y === null || radius === null ? null : { x, y, radius } };
}

function toPage(row: PageRow & { narrations: NarrationRow[] }): Page {
  const wordsNow = hashWords(row.text);
  return {
    id: row.id,
    pageNumber: row.pageNumber,
    text: row.text,
    illustrationPrompt: row.illustrationPrompt,
    picture: readFile(row, "picture"),
    pictureState: row.pictureState,
    tapTarget: toTapTarget(row),
    approved: row.approvedAt !== null,
    narrations: row.narrations.map((narration) => toNarration(narration, wordsNow)),
  };
}

/** The rows in the book's shape. The caller parses it, so a row that broke a rule never gets out. */
export const toBook = (row: WholeBookRow): Book => ({
  id: row.id,
  ownerId: row.ownerId,
  kind: row.kind,
  title: row.title,
  scriptureRef: row.scriptureRef,
  value: row.value,
  closingVerseRef: row.closingVerseRef,
  translation: row.translation,
  questions: row.questions,
  ageBand: row.ageBand,
  pageCount: row.pageCount,
  styleId: row.styleId,
  idea: row.idea,
  storyPlan: row.storyPlan,
  language: row.language,
  visibility: row.visibility,
  state: row.state,
  faithfulness: row.faithfulness,
  cover: toCover(row),
  characters: row.characters.map(toCharacter),
  pages: row.pages.map(toPage),
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/** Every file the book's rows name. */
export const filesOf = (row: WholeBookRow): FileRef[] =>
  [
    readFile(row, "coverArt"),
    readFile(row, "coverTitled"),
    ...row.characters.map((character) => readFile(character, "reference")),
    ...row.pages.flatMap((page) => [readFile(page, "picture"), ...page.narrations.map(audioOf)]),
  ].filter((file) => file !== null);
