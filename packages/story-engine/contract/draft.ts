import {
  ageBand,
  pageCount,
  pictureStyle,
  storyKind,
  translation,
  type AgeBand,
  type PageCount,
  type StoryKind,
} from "@swistory/shared/db/values";
import { z } from "zod";
import { characterDescription, characterName, pageTextFor } from "./book";
import { checkKind, report } from "./kind-rules";
import { filled, MAX_CHARACTERS, questions, reference, tapLabel, value } from "./text";

/** What the grown-up chose: everything a book has before its story is written. */
export const bookChoicesSchema = z
  .object({
    kind: storyKind,
    idea: filled(MAX_CHARACTERS.idea),
    storyPlan: filled(MAX_CHARACTERS.storyPlan),
    scriptureRef: reference.nullable(),
    value: value.nullable(),
    ageBand,
    pageCount,
    styleId: pictureStyle,
    translation,
  })
  .superRefine((choices, ctx) => checkKind(choices, ctx, { written: false }));
export type BookChoices = z.infer<typeof bookChoicesSchema>;

/**
 * What a model can know of a story. No ids, files, or states, and no verse words: the closing
 * verse is a reference. The pages are in order; `saveStory` numbers them.
 */
export const storyDraftSchema = z
  .object({
    title: filled(MAX_CHARACTERS.title),
    kind: storyKind,
    scriptureRef: reference.nullable(),
    value: value.nullable(),
    characters: z.array(z.object({ name: characterName, description: characterDescription })).min(1).max(4),
    cover: z.object({ illustrationPrompt: filled(MAX_CHARACTERS.illustrationPrompt) }),
    pages: z
      .array(
        z.object({
          text: filled(MAX_CHARACTERS.pageText),
          illustrationPrompt: filled(MAX_CHARACTERS.illustrationPrompt),
          tapTarget: z.object({ label: tapLabel, object: filled(MAX_CHARACTERS.tapObject) }),
        }),
      )
      .min(1),
    closingVerseRef: reference.nullable(),
    questions: questions.min(1),
  })
  .superRefine((draft, ctx) => checkKind(draft, ctx, { written: true }));
export type StoryDraft = z.infer<typeof storyDraftSchema>;

/** A draft that fits the book it was asked for: its kind, its length, and its band's words. */
export function storyDraftSchemaFor(book: { kind: StoryKind; ageBand: AgeBand; pageCount: PageCount }) {
  const text = pageTextFor(book.ageBand);
  return storyDraftSchema.superRefine((draft, ctx) => {
    if (draft.kind !== book.kind) report(ctx, ["kind"], `This book is a ${book.kind} story`);
    if (draft.pages.length !== book.pageCount) report(ctx, ["pages"], `This book has ${book.pageCount} pages`);
    draft.pages.forEach((page, index) => {
      const issue = text.safeParse(page.text).error?.issues[0];
      if (issue) report(ctx, ["pages", index, "text"], issue.message);
    });
  });
}
