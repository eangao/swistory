import type { Db } from "@swistory/shared/db";
import { books, characters, pages } from "@swistory/shared/db/schema";
import type { FileStore } from "@swistory/shared/storage";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  bookChoicesSchema,
  faithfulnessNoteSchema,
  storyDraftSchema,
  storyDraftSchemaFor,
  visibility as visibilitySchema,
  type Book,
  type BookChoices,
  type FaithfulnessNote,
  type FileRef,
  type StoryDraft,
  type Visibility,
} from "../contract";
import { changeBook } from "./change";
import { BookStoreError, notFound } from "./errors";
import { fileColumns } from "./files";
import { getBook } from "./read";
import { filesOf, findWholeBook } from "./rows";

/** A new book in `draft`, from what the grown-up chose. */
export async function createBook(db: Db, ownerId: string, choices: BookChoices): Promise<Book> {
  const [row] = await db
    .insert(books)
    .values({ ...bookChoicesSchema.parse(choices), ownerId })
    .returning({ id: books.id });
  return (await getBook(db, row!.id))!;
}

/** Saves over a draft with what the grown-up has chosen now. A book past `draft` keeps its choices. */
export async function setChoices(db: Db, bookId: string, choices: BookChoices): Promise<void> {
  const parsed = bookChoicesSchema.parse(choices);
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    if (book.state !== "draft") {
      throw new BookStoreError("not_allowed", "Only a draft's choices can change");
    }
    await tx.update(books).set(parsed).where(eq(books.id, bookId));
  });
}

/**
 * Writes a story into its book. A second story replaces the first whole: its pages, characters,
 * and pictures go, and nothing stays approved. Returns the files no longer used, for the caller to
 * remove from the file store.
 */
export async function saveStory(db: Db, bookId: string, draft: StoryDraft): Promise<FileRef[]> {
  return changeBook(db, bookId, { reopens: true }, async (tx, book) => {
    const story = storyDraftSchemaFor(book).parse(draft);
    const before = await findWholeBook(tx, eq(books.id, bookId));

    await tx.delete(pages).where(eq(pages.bookId, bookId));
    await tx.delete(characters).where(eq(characters.bookId, bookId));
    await tx.insert(characters).values(
      story.characters.map((character, index) => ({ ...character, bookId, position: index + 1 })),
    );
    await tx.insert(pages).values(
      story.pages.map(({ text, illustrationPrompt, tapTarget }, index) => ({
        bookId,
        pageNumber: index + 1,
        text,
        illustrationPrompt,
        tapLabel: tapTarget.label,
        tapObject: tapTarget.object,
      })),
    );
    await tx
      .update(books)
      .set({
        title: story.title,
        questions: story.questions,
        closingVerseRef: story.closingVerseRef,
        faithfulness: null,
        coverIllustrationPrompt: story.cover.illustrationPrompt,
        ...fileColumns("coverArt", null),
        coverArtState: "waiting",
        ...fileColumns("coverTitled", null),
        coverApprovedAt: null,
      })
      .where(eq(books.id, bookId));
    return before ? filesOf(before) : [];
  });
}

/** The Talk about it questions. The adult typed them, so nothing is unapproved. */
export async function setQuestions(db: Db, bookId: string, questions: string[]): Promise<void> {
  const parsed = storyDraftSchema.shape.questions.parse(questions);
  await changeBook(db, bookId, { reopens: false }, (tx) =>
    tx.update(books).set({ questions: parsed }).where(eq(books.id, bookId)),
  );
}

/** What the faithfulness check found added to the passage. */
export async function setFaithfulness(db: Db, bookId: string, notes: FaithfulnessNote[]): Promise<void> {
  await changeBook(db, bookId, { reopens: false }, async (tx, book) => {
    if (book.kind !== "bible") {
      throw new BookStoreError("not_allowed", "Only a Bible story is checked against its passage");
    }
    const faithfulness = z
      .array(faithfulnessNoteSchema.refine(({ pageNumber }) => pageNumber <= book.pageCount, "No such page"))
      .parse(notes);
    await tx.update(books).set({ faithfulness }).where(eq(books.id, bookId));
  });
}

/** Nothing sets `public` before the public library (item 18), where swiStories reviews a book first. */
export async function setVisibility(db: Db, bookId: string, visibility: Visibility): Promise<void> {
  const parsed = visibilitySchema.parse(visibility);
  await changeBook(db, bookId, { reopens: false }, (tx) =>
    tx.update(books).set({ visibility: parsed }).where(eq(books.id, bookId)),
  );
}

/**
 * Removes the book's rows, then its files. When a file cannot be removed the rest still are, and
 * the error says how many are left; the book is gone either way.
 */
export async function deleteBook(db: Db, files: FileStore, bookId: string): Promise<void> {
  const unused = await db.transaction(async (tx) => {
    await tx.select({ id: books.id }).from(books).where(eq(books.id, bookId)).for("update");
    const row = await findWholeBook(tx, eq(books.id, bookId));
    if (!row) throw notFound("book");
    await tx.delete(books).where(eq(books.id, bookId));
    return filesOf(row);
  });
  const results = await Promise.allSettled(unused.map((file) => files.remove(file.key)));
  const failures = results.filter((result) => result.status === "rejected").map((result) => result.reason as unknown);
  if (failures.length > 0) {
    throw new AggregateError(failures, `The book is gone, but ${failures.length} file(s) could not be removed`);
  }
}
