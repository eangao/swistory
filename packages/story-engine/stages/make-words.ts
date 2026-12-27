import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { accounts } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { lookUpPassage } from "../bible";
import { pageTextFor, storyDraftSchemaFor, type Book, type FaithfulnessNote, type Page } from "../contract";
import { getBook, saveRewrite, saveStory, setFaithfulness } from "../store";
import { callProvider, PartFailed, withTries, type Made, type PartContext } from "./call";
import { partsAfterStory } from "./parts";

// The parts made of words: the story, its check against the passage, and a page's new words.

/** An answer can keep to the contract and still not fit this book. The store would throw on it. */
function fitting<T>(schema: z.ZodType<T>, answer: T, what: string): T {
  const result = schema.safeParse(answer);
  if (!result.success) throw new PartFailed("failed", "provider_problem", what);
  return result.data;
}

async function passageOf(book: Book): Promise<{ scriptureRef: string; passageText: string }> {
  // A Bible story always has a reference: the contract's rule.
  const scriptureRef = book.scriptureRef!;
  const passage = await lookUpPassage(scriptureRef, book.translation);
  if (!passage.found) throw new PartFailed("failed", "passage_missing", "lookUpPassage");
  return { scriptureRef, passageText: passage.text };
}

/** The owner's church as it is now, since it may change while a job runs. No key when there is none. */
async function churchOf({ deps }: PartContext, book: Book): Promise<{ church?: string }> {
  const [owner] = await deps.db.select({ settings: accounts.settings }).from(accounts).where(eq(accounts.id, book.ownerId));
  const { church } = accountSettingsSchema.parse(owner?.settings ?? {});
  return church === null ? {} : { church };
}

export async function makeStory(ctx: PartContext, book: Book): Promise<Made> {
  const { kind, storyPlan: plan, ageBand, pageCount } = book;
  const passage = kind === "bible" ? await passageOf(book) : { scriptureRef: null, passageText: null };
  const answer = await withTries(ctx, "story.writeStory", async () =>
    callProvider(ctx, "story", "writeStory", { kind, plan, ageBand, pageCount, ...passage, ...(await churchOf(ctx, book)) }),
  );
  const draft = fitting(storyDraftSchemaFor(book), answer, "story.writeStory");
  return {
    files: [],
    save: async (tx, job) => {
      const unused = await saveStory(tx, book.id, draft);
      const written = (await getBook(tx, book.id))!;
      job.progress.parts.push(...partsAfterStory(written, job.progress.voiceId));
      return unused;
    },
  };
}

async function checkPages(ctx: PartContext, book: Book, pages: string[]): Promise<FaithfulnessNote[]> {
  const passage = await passageOf(book);
  const notes = await withTries(ctx, "faithfulness.check", () =>
    callProvider(ctx, "faithfulness", "check", { ...passage, pages }),
  );
  if (notes.some((note) => note.pageNumber > book.pageCount)) {
    throw new PartFailed("failed", "provider_problem", "faithfulness.check");
  }
  return notes;
}

export async function makeCheck(ctx: PartContext, book: Book): Promise<Made> {
  const notes = await checkPages(ctx, book, book.pages.map((page) => page.text));
  return {
    files: [],
    save: async (tx) => {
      await setFaithfulness(tx, book.id, notes);
      return [];
    },
  };
}

/** Nothing is saved until the check has run on the book with the new words in place. */
export async function makeWords(ctx: PartContext, book: Book, page: Page): Promise<Made> {
  const { kind, ageBand } = book;
  const { pageNumber } = page;
  const pages = book.pages.map((each) => each.text);
  const answer = await withTries(ctx, "rewrite.rewritePage", async () =>
    callProvider(ctx, "rewrite", "rewritePage", { kind, ageBand, pages, pageNumber, ...(await churchOf(ctx, book)) }),
  );
  const text = fitting(pageTextFor(ageBand), answer.text, "rewrite.rewritePage");
  const rewritten = pages.map((each, index) => (index === pageNumber - 1 ? text : each));
  const notes = kind === "bible" ? await checkPages(ctx, book, rewritten) : null;
  return {
    files: [],
    save: async (tx) => {
      await saveRewrite(tx, page.id, { text, notes });
      return [];
    },
  };
}
