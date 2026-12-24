import type { Db } from "@swistory/shared/db";
import { books, characters, narrations, pages } from "@swistory/shared/db/schema";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import {
  characterSchema,
  coverSchema,
  fileRefSchema,
  narrationSchema,
  pageSchema,
  pageTextFor,
  pictureState as pictureStateSchema,
  storyDraftSchema,
  tapTargetSchema,
  type Character,
  type Cover,
  type FileRef,
  type PictureState,
  type TapTarget,
} from "../contract";
import { changeBook, changeCharacter, changePage } from "./change";
import { BookStoreError } from "./errors";
import { fileColumns, leftOver, readFile } from "./files";
import { hashWords } from "./hash";
import { audioOf } from "./rows";

// The single changes to a page, the cover, and a character. One that replaces a file returns the
// files no longer used, for the caller to remove from the file store once this has returned.

const needsFile = (state: PictureState, file: FileRef | null, what: string) => {
  pictureStateSchema.parse(state);
  if (state === "ready" && !file) throw new BookStoreError("not_ready", `${what} has no picture to be ready`);
};

/** Changes a page's words and unapproves it. Its narrations are stale until they are made again. */
export async function setPageWords(db: Db, pageId: string, text: string): Promise<void> {
  await changePage(db, pageId, { reopens: true }, (tx, _page, book) =>
    tx
      .update(pages)
      .set({ text: pageTextFor(book.ageBand).parse(text), approvedAt: null })
      .where(eq(pages.id, pageId)),
  );
}

/** Gives a page its picture, ready to check. The spot goes: it was placed on the old picture. */
export async function setPagePicture(db: Db, pageId: string, picture: FileRef): Promise<FileRef[]> {
  const file = fileRefSchema.parse(picture);
  return changePage(db, pageId, { reopens: true }, async (tx, page) => {
    await tx
      .update(pages)
      .set({
        ...fileColumns("picture", file),
        pictureState: "ready",
        tapX: null,
        tapY: null,
        tapRadius: null,
        approvedAt: null,
      })
      .where(eq(pages.id, pageId));
    return leftOver(readFile(page, "picture"), file);
  });
}

/** Says how a page's picture is coming along. The old picture stays until a new one is given. */
export async function setPictureState(db: Db, pageId: string, state: PictureState): Promise<void> {
  await changePage(db, pageId, { reopens: true }, (tx, page) => {
    needsFile(state, readFile(page, "picture"), "This page");
    return tx.update(pages).set({ pictureState: state, approvedAt: null }).where(eq(pages.id, pageId));
  });
}

export async function setTapTarget(db: Db, pageId: string, tapTarget: TapTarget): Promise<void> {
  const { label, object, spot } = tapTargetSchema.parse(tapTarget);
  await changePage(db, pageId, { reopens: true }, (tx) =>
    tx
      .update(pages)
      .set({
        tapLabel: label,
        tapObject: object,
        tapX: spot?.x ?? null,
        tapY: spot?.y ?? null,
        tapRadius: spot?.radius ?? null,
        approvedAt: null,
      })
      .where(eq(pages.id, pageId)),
  );
}

export const newNarrationSchema = narrationSchema.omit({ stale: true }).extend({ text: pageSchema.shape.text });
/** A narration with `text`, the words the voice read. If the page has changed since, it is stale at once. */
export type NewNarration = z.infer<typeof newNarrationSchema>;

/**
 * Adds or replaces the narration of one page in one voice. One made from old words never replaces
 * a fresh one: it comes back as the file no longer used.
 */
export async function saveNarration(db: Db, pageId: string, narration: NewNarration): Promise<FileRef[]> {
  const { text, audio, voiceId, durationMs, words } = newNarrationSchema.parse(narration);
  const values = {
    audioKey: audio.key,
    audioMimeType: audio.mimeType,
    audioWidth: audio.width,
    audioHeight: audio.height,
    durationMs,
    words,
    textHash: hashWords(text),
  };
  return changePage(db, pageId, { reopens: false }, async (tx, page) => {
    const [old] = await tx
      .select()
      .from(narrations)
      .where(and(eq(narrations.pageId, pageId), eq(narrations.voiceId, voiceId)));
    const wanted = hashWords(page.text);
    if (old?.textHash === wanted && values.textHash !== wanted) return leftOver(audio, audioOf(old));
    await tx
      .insert(narrations)
      .values({ pageId, voiceId, ...values })
      .onConflictDoUpdate({ target: [narrations.pageId, narrations.voiceId], set: values });
    return leftOver(old ? audioOf(old) : null, audio);
  });
}

/** A new title unapproves the cover and drops the drawn one, which says the old title. */
export async function setTitle(db: Db, bookId: string, title: string): Promise<FileRef[]> {
  const parsed = storyDraftSchema.shape.title.parse(title);
  return changeBook(db, bookId, { reopens: true }, async (tx, book) => {
    await tx
      .update(books)
      .set({ title: parsed, ...fileColumns("coverTitled", null), coverApprovedAt: null })
      .where(eq(books.id, bookId));
    return leftOver(readFile(book, "coverTitled"), null);
  });
}

/** Gives the cover its art, ready to check. The drawn title goes: it was drawn on the old art. */
export async function setCoverArt(db: Db, bookId: string, art: FileRef): Promise<FileRef[]> {
  const file = fileRefSchema.parse(art);
  return changeBook(db, bookId, { reopens: true }, async (tx, book) => {
    await tx
      .update(books)
      .set({
        ...fileColumns("coverArt", file),
        coverArtState: "ready",
        ...fileColumns("coverTitled", null),
        coverApprovedAt: null,
      })
      .where(eq(books.id, bookId));
    return [...leftOver(readFile(book, "coverArt"), file), ...leftOver(readFile(book, "coverTitled"), null)];
  });
}

/** Says how the cover's art is coming along. The old art stays until new art is given. */
export async function setCoverArtState(db: Db, bookId: string, state: PictureState): Promise<void> {
  await changeBook(db, bookId, { reopens: true }, (tx, book) => {
    needsFile(state, readFile(book, "coverArt"), "This cover");
    return tx.update(books).set({ coverArtState: state, coverApprovedAt: null }).where(eq(books.id, bookId));
  });
}

/** The art with the title drawn on it, and how it was drawn. */
export async function setCoverTitle(
  db: Db,
  bookId: string,
  title: Pick<Cover, "titled" | "titlePosition" | "showReference">,
): Promise<FileRef[]> {
  const { titled, titlePosition, showReference } = coverSchema.shape;
  const parsed = {
    titled: titled.parse(title.titled),
    coverTitlePosition: titlePosition.parse(title.titlePosition),
    coverShowReference: showReference.parse(title.showReference),
  };
  return changeBook(db, bookId, { reopens: true }, async (tx, book) => {
    const { titled: file, ...columns } = parsed;
    await tx
      .update(books)
      .set({ ...columns, ...fileColumns("coverTitled", file), coverApprovedAt: null })
      .where(eq(books.id, bookId));
    return leftOver(readFile(book, "coverTitled"), file);
  });
}

/** Changes who a character is. It unapproves nothing: the pictures drawn again afterwards do. */
export async function setCharacter(
  db: Db,
  characterId: string,
  character: Pick<Character, "name" | "description">,
): Promise<void> {
  const { name, description } = characterSchema.shape;
  const values = { name: name.parse(character.name), description: description.parse(character.description) };
  await changeCharacter(db, characterId, (tx) =>
    tx.update(characters).set(values).where(eq(characters.id, characterId)),
  );
}

/** Gives a character the picture every page is drawn from. */
export async function setCharacterReference(db: Db, characterId: string, reference: FileRef): Promise<FileRef[]> {
  const file = fileRefSchema.parse(reference);
  return changeCharacter(db, characterId, async (tx, character) => {
    await tx
      .update(characters)
      .set({ ...fileColumns("reference", file), referenceState: "ready" })
      .where(eq(characters.id, characterId));
    return leftOver(readFile(character, "reference"), file);
  });
}

export async function setCharacterReferenceState(db: Db, characterId: string, state: PictureState): Promise<void> {
  await changeCharacter(db, characterId, (tx, character) => {
    needsFile(state, readFile(character, "reference"), "This character");
    return tx.update(characters).set({ referenceState: state }).where(eq(characters.id, characterId));
  });
}
