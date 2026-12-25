import { relations, sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  ageBand,
  bookState,
  language,
  PAGE_COUNTS,
  pictureState,
  pictureStyle,
  storyKind,
  titlePosition,
  translation,
  visibility,
  type AgeBand,
  type BookState,
  type Language,
  type PageCount,
  type PictureState,
  type PictureStyle,
  type StoryKind,
  type TitlePosition,
  type Translation,
  type Visibility,
} from "../values";
import { accounts } from "./accounts";
import { approvedIsReady, fixed, id, oneOf, readyHasFile, rule, time, times, wholeFile } from "./columns";

// Only the book store (@swistory/story-engine/store) turns these rows into a book and back.

/** A book, with its one cover as `cover_*` columns. */
export const books = pgTable(
  "books",
  {
    id: id(),
    ownerId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    kind: fixed<StoryKind>().notNull(),
    title: text().notNull().default(""),
    // References only. The words of a verse come from the lookup and are never stored on a book.
    scriptureRef: text(),
    value: text(),
    closingVerseRef: text(),
    translation: fixed<Translation>().notNull(),
    questions: jsonb().$type<string[]>().notNull().default([]),
    ageBand: fixed<AgeBand>().notNull(),
    pageCount: integer().$type<PageCount>().notNull(),
    styleId: fixed<PictureStyle>().notNull(),
    idea: text().notNull(),
    storyPlan: text().notNull(),
    language: fixed<Language>().notNull().default("en"),
    visibility: fixed<Visibility>().notNull().default("only_me"),
    state: fixed<BookState>().notNull().default("draft"),
    faithfulness: jsonb().$type<{ pageNumber: number; note: string }[]>(),
    // The whole book's approval; the cover's own is below.
    approvedAt: time(),

    coverIllustrationPrompt: text().notNull().default(""),
    coverArtKey: text(),
    coverArtMimeType: text(),
    coverArtWidth: integer(),
    coverArtHeight: integer(),
    coverArtState: fixed<PictureState>().notNull().default("waiting"),
    coverTitledKey: text(),
    coverTitledMimeType: text(),
    coverTitledWidth: integer(),
    coverTitledHeight: integer(),
    coverTitlePosition: fixed<TitlePosition>().notNull().default("top"),
    coverShowReference: boolean().notNull().default(true),
    coverApprovedAt: time(),
    ...times(),
  },
  (t) => [
    index("books_owner_id_updated_at_index").on(t.ownerId, t.updatedAt),
    oneOf("books_kind_check", t.kind, storyKind),
    oneOf("books_translation_check", t.translation, translation),
    oneOf("books_age_band_check", t.ageBand, ageBand),
    oneOf("books_style_id_check", t.styleId, pictureStyle),
    oneOf("books_language_check", t.language, language),
    oneOf("books_visibility_check", t.visibility, visibility),
    oneOf("books_state_check", t.state, bookState),
    oneOf("books_cover_art_state_check", t.coverArtState, pictureState),
    oneOf("books_cover_title_position_check", t.coverTitlePosition, titlePosition),
    rule("books_page_count_check", sql`${t.pageCount} in (${sql.raw(PAGE_COUNTS.join(", "))})`),
    rule(
      "books_kind_fits_check",
      sql`(${t.kind} = 'bible' and ${t.scriptureRef} is not null and ${t.value} is null) or (${t.kind} = 'character' and ${t.scriptureRef} is null and ${t.value} is not null)`,
    ),
    rule("books_faithfulness_check", sql`${t.faithfulness} is null or ${t.kind} = 'bible'`),
    rule("books_approved_check", sql`(${t.state} = 'approved') = (${t.approvedAt} is not null)`),
    wholeFile("books_cover_art_file_check", {
      key: t.coverArtKey,
      mimeType: t.coverArtMimeType,
      width: t.coverArtWidth,
      height: t.coverArtHeight,
    }),
    wholeFile("books_cover_titled_file_check", {
      key: t.coverTitledKey,
      mimeType: t.coverTitledMimeType,
      width: t.coverTitledWidth,
      height: t.coverTitledHeight,
    }),
    readyHasFile("books_cover_art_ready_check", t.coverArtState, t.coverArtKey),
    approvedIsReady("books_cover_approved_check", t.coverApprovedAt, t.coverArtState),
  ],
).enableRLS();

/** A character in a book. */
export const characters = pgTable(
  "characters",
  {
    id: id(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    name: text().notNull(),
    description: text().notNull(),
    referenceKey: text(),
    referenceMimeType: text(),
    referenceWidth: integer(),
    referenceHeight: integer(),
    referenceState: fixed<PictureState>().notNull().default("waiting"),
    ...times(),
  },
  (t) => [
    unique("characters_book_id_position_unique").on(t.bookId, t.position),
    rule("characters_position_check", sql`${t.position} >= 1`),
    oneOf("characters_reference_state_check", t.referenceState, pictureState),
    wholeFile("characters_reference_file_check", {
      key: t.referenceKey,
      mimeType: t.referenceMimeType,
      width: t.referenceWidth,
      height: t.referenceHeight,
    }),
    readyHasFile("characters_reference_ready_check", t.referenceState, t.referenceKey),
  ],
).enableRLS();

/** A story page. The cover and the end page are not rows here. */
export const pages = pgTable(
  "pages",
  {
    id: id(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    pageNumber: integer().notNull(),
    text: text().notNull(),
    illustrationPrompt: text().notNull(),
    pictureKey: text(),
    pictureMimeType: text(),
    pictureWidth: integer(),
    pictureHeight: integer(),
    pictureState: fixed<PictureState>().notNull().default("waiting"),
    tapLabel: text().notNull(),
    tapObject: text().notNull(),
    // Fractions of the picture, all null when the whole picture is tappable.
    tapX: doublePrecision(),
    tapY: doublePrecision(),
    tapRadius: doublePrecision(),
    approvedAt: time(),
    ...times(),
  },
  (t) => [
    unique("pages_book_id_page_number_unique").on(t.bookId, t.pageNumber),
    rule("pages_page_number_check", sql`${t.pageNumber} >= 1`),
    oneOf("pages_picture_state_check", t.pictureState, pictureState),
    wholeFile("pages_picture_file_check", {
      key: t.pictureKey,
      mimeType: t.pictureMimeType,
      width: t.pictureWidth,
      height: t.pictureHeight,
    }),
    readyHasFile("pages_picture_ready_check", t.pictureState, t.pictureKey),
    approvedIsReady("pages_approved_check", t.approvedAt, t.pictureState),
    rule(
      "pages_tap_spot_check",
      sql`num_nulls(${t.tapX}, ${t.tapY}, ${t.tapRadius}) in (0, 3) and (${t.tapX} is null or (${t.tapX} between 0 and 1 and ${t.tapY} between 0 and 1 and ${t.tapRadius} > 0 and ${t.tapRadius} <= 1))`,
    ),
  ],
).enableRLS();

/** One page read aloud in one voice. */
export const narrations = pgTable(
  "narrations",
  {
    id: id(),
    pageId: uuid()
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    // Not a fixed list: item 12 names the voices with no change here.
    voiceId: text().notNull(),
    audioKey: text().notNull(),
    audioMimeType: text().notNull(),
    audioWidth: integer(),
    audioHeight: integer(),
    durationMs: integer().notNull(),
    words: jsonb().$type<{ text: string; startMs: number; endMs: number }[]>().notNull(),
    // The words it was made from. The store compares it with the page's words to say `stale`.
    textHash: text().notNull(),
    ...times(),
  },
  (t) => [
    unique("narrations_page_id_voice_id_unique").on(t.pageId, t.voiceId),
    rule("narrations_duration_ms_check", sql`${t.durationMs} > 0`),
    wholeFile("narrations_audio_file_check", {
      key: t.audioKey,
      mimeType: t.audioMimeType,
      width: t.audioWidth,
      height: t.audioHeight,
    }),
  ],
).enableRLS();

// So the store can read a whole book in one statement.
export const booksRelations = relations(books, ({ many }) => ({
  characters: many(characters),
  pages: many(pages),
}));

export const charactersRelations = relations(characters, ({ one }) => ({
  book: one(books, { fields: [characters.bookId], references: [books.id] }),
}));

export const pagesRelations = relations(pages, ({ one, many }) => ({
  book: one(books, { fields: [pages.bookId], references: [books.id] }),
  narrations: many(narrations),
}));

export const narrationsRelations = relations(narrations, ({ one }) => ({
  page: one(pages, { fields: [narrations.pageId], references: [pages.id] }),
}));
