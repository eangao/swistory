import {
  ageBand,
  bookState,
  language,
  pageCount,
  pictureState,
  pictureStyle,
  storyKind,
  titlePosition,
  translation,
  visibility,
  type AgeBand,
} from "@swistory/shared/db/values";
import { z } from "zod";
import { AGE_BANDS } from "./age-bands";
import { fileRefSchema } from "./file";
import { checkKind, report } from "./kind-rules";
import { countWords, filled, MAX_CHARACTERS, questions, reference, tapLabel, value } from "./text";

// The book's shape (the book contract design, section 6). The names and the rules here are fixed:
// changing one is its own small PR. The objects are kept apart from their rules so that the view
// and the approved book can be made from them.

const fraction = z.number().min(0).max(1);

export const tapTargetSchema = z.object({
  /** What the child is shown, such as "the lost sheep". */
  label: tapLabel,
  /** What it is in the picture. */
  object: filled(MAX_CHARACTERS.tapObject),
  /** Fractions of the picture, x and y the centre, the radius of its width. Null: the whole picture is tappable. */
  spot: z.object({ x: fraction, y: fraction, radius: fraction.positive() }).nullable(),
});
export type TapTarget = z.infer<typeof tapTargetSchema>;

export const wordTimingSchema = z.object({
  text: z.string().min(1),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
});
export type WordTiming = z.infer<typeof wordTimingSchema>;

/** One per spoken word, in order. */
export const wordTimingsSchema = z
  .array(wordTimingSchema)
  .refine(
    (words) =>
      words.every((word, i) => word.endMs >= word.startMs && word.startMs >= (words[i - 1]?.startMs ?? 0)),
    "Each word ends after it starts, and the words are in order",
  );

export const durationMs = z.number().int().positive();
export const voiceId = z.string().min(1).max(100);

export const narrationObject = z.object({
  voiceId,
  audio: fileRefSchema,
  durationMs,
  words: wordTimingsSchema,
  /** The page's words changed since this was made. Read mode never plays a stale narration. */
  stale: z.boolean(),
});
export const narrationSchema = narrationObject;
export type Narration = z.infer<typeof narrationSchema>;

const LONGEST = Math.max(...Object.values(AGE_BANDS).map((band) => band.maxWordsPerPage));

export const pageObject = z.object({
  id: z.uuid(),
  pageNumber: z.number().int().min(1),
  text: filled(MAX_CHARACTERS.pageText).refine((text) => countWords(text) <= LONGEST, `At most ${LONGEST} words`),
  /** The scene, with no art style in it. */
  illustrationPrompt: filled(MAX_CHARACTERS.illustrationPrompt),
  picture: fileRefSchema.nullable(),
  pictureState,
  tapTarget: tapTargetSchema,
  approved: z.boolean(),
  narrations: z.array(narrationSchema),
});

/** A page by itself. How many words it may have depends on the book: see `pageSchemaFor`. */
export const pageSchema = pageObject.superRefine((page, ctx) => {
  if (page.pictureState === "ready" && !page.picture) report(ctx, ["picture"], "A ready picture has a file");
  if (page.approved && page.pictureState !== "ready") {
    report(ctx, ["approved"], "A page is approved only with a ready picture");
  }
});
export type Page = z.infer<typeof pageSchema>;

const fitsBand = (text: string, band: AgeBand) => countWords(text) <= AGE_BANDS[band].maxWordsPerPage;
const tooLong = (band: AgeBand) => `At most ${AGE_BANDS[band].maxWordsPerPage} words for ages ${band}`;

/** A page's words, held to the most its band allows. */
export const pageTextFor = (band: AgeBand) =>
  filled(MAX_CHARACTERS.pageText).refine((text) => fitsBand(text, band), tooLong(band));

/** A page held to the most words its band allows. */
export const pageSchemaFor = (band: AgeBand) =>
  pageSchema.refine((page) => fitsBand(page.text, band), { path: ["text"], message: tooLong(band) });

export const coverObject = z.object({
  /** Empty until the story is written. */
  illustrationPrompt: z.string().max(MAX_CHARACTERS.illustrationPrompt),
  /** The picture with no title on it. */
  art: fileRefSchema.nullable(),
  artState: pictureState,
  /** The art with the title drawn on by the app. */
  titled: fileRefSchema.nullable(),
  titlePosition,
  showReference: z.boolean(),
  approved: z.boolean(),
});

export const coverSchema = coverObject.superRefine((cover, ctx) => {
  if (cover.artState === "ready" && !cover.art) report(ctx, ["art"], "Ready art has a file");
  if (cover.approved && cover.artState !== "ready") {
    report(ctx, ["approved"], "A cover is approved only with ready art");
  }
});
export type Cover = z.infer<typeof coverSchema>;

export const characterName = filled(MAX_CHARACTERS.characterName);
export const characterDescription = filled(MAX_CHARACTERS.characterDescription);

export const characterObject = z.object({
  id: z.uuid(),
  position: z.number().int().min(1),
  name: characterName,
  /** The fixed look, used in every picture. */
  description: characterDescription,
  /** The picture every page is drawn from. */
  reference: fileRefSchema.nullable(),
  referenceState: pictureState,
});

export const characterSchema = characterObject.refine(
  (character) => character.referenceState !== "ready" || character.reference !== null,
  { path: ["reference"], message: "A ready reference has a file" },
);
export type Character = z.infer<typeof characterSchema>;

export const faithfulnessNoteSchema = z.object({
  pageNumber: z.number().int().min(1),
  note: filled(MAX_CHARACTERS.note),
});
export type FaithfulnessNote = z.infer<typeof faithfulnessNoteSchema>;

export const bookObject = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  kind: storyKind,
  /** Empty until the story is written. */
  title: z.string().max(MAX_CHARACTERS.title),
  scriptureRef: reference.nullable(),
  value: value.nullable(),
  /** A character-building story has one from the moment it is written. A reference only. */
  closingVerseRef: reference.nullable(),
  /** Fixed when the book is created. */
  translation,
  /** The Talk about it questions. */
  questions,
  /** Who the book is for: a fact about the book, never about a child. */
  ageBand,
  /** Story pages only. */
  pageCount,
  styleId: pictureStyle,
  idea: filled(MAX_CHARACTERS.idea),
  storyPlan: filled(MAX_CHARACTERS.storyPlan),
  language,
  visibility,
  state: bookState,
  /** What was found added to the passage. Null until the check has run. */
  faithfulness: z.array(faithfulnessNoteSchema).nullable(),
  cover: coverSchema,
  characters: z.array(characterSchema).max(4),
  /** All of them in order, or none before the story is written. */
  pages: z.array(pageSchema),
  createdAt: z.date(),
  updatedAt: z.date(),
});

type BookFields = z.infer<typeof bookObject>;

function checkBook(book: BookFields, ctx: z.RefinementCtx) {
  const complete = book.state === "in_review" || book.state === "approved";
  const written = complete || book.pages.length > 0;

  checkKind(book, ctx, { written });
  if (written) {
    if (!book.title.trim()) report(ctx, ["title"], "A written book has a title");
    if (book.characters.length === 0) report(ctx, ["characters"], "A written book has a character");
    if (book.questions.length === 0) report(ctx, ["questions"], "A written book has a question");
    if (book.pages.length !== book.pageCount) report(ctx, ["pages"], `This book has ${book.pageCount} pages`);
  }
  if (book.pages.some((page, index) => page.pageNumber !== index + 1)) {
    report(ctx, ["pages"], "Pages are numbered from 1, in order");
  }
  book.pages.forEach((page, index) => {
    if (!fitsBand(page.text, book.ageBand)) report(ctx, ["pages", index, "text"], tooLong(book.ageBand));
  });

  if (book.faithfulness && book.kind !== "bible") {
    report(ctx, ["faithfulness"], "Only a Bible story is checked against its passage");
  }
  book.faithfulness?.forEach((note, index) => {
    if (note.pageNumber > book.pageCount) {
      report(ctx, ["faithfulness", index, "pageNumber"], "The book has no such page");
    }
  });

  if (book.state === "approved") {
    book.pages.forEach((page, index) => {
      if (!page.approved) report(ctx, ["pages", index, "approved"], "Every page of an approved book is approved");
    });
    if (!book.cover.approved) report(ctx, ["cover", "approved"], "The cover of an approved book is approved");
  }
}

export const bookSchema = bookObject.superRefine(checkBook);
export type Book = z.infer<typeof bookSchema>;

/** The only shape the reader app accepts: every page and the cover approved, each with its picture. */
export const approvedBook = bookObject
  .extend({
    state: z.literal("approved"),
    cover: coverObject.extend({ art: fileRefSchema, artState: z.literal("ready"), approved: z.literal(true) }),
    pages: z.array(
      pageObject.extend({ picture: fileRefSchema, pictureState: z.literal("ready"), approved: z.literal(true) }),
    ),
  })
  .superRefine(checkBook);
export type ApprovedBook = z.infer<typeof approvedBook>;
