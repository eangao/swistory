import { z } from "zod";

/** Counts words by splitting on white space. The one way a word is counted, everywhere. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** The most characters each kind of text may have. Wide on purpose: they stop a runaway answer. */
export const MAX_CHARACTERS = {
  title: 120,
  idea: 2000,
  storyPlan: 4000,
  pageText: 1500,
  illustrationPrompt: 2000,
  characterName: 80,
  characterDescription: 1500,
  tapObject: 200,
  reference: 120,
  value: 80,
  question: 300,
  note: 1000,
} as const;

/** Text with something in it, up to a number of characters. */
export const filled = (max: number) => z.string().max(max).regex(/\S/, "Must not be empty");

/** A Bible reference such as "Luke 15:3-7", never the words. Whether it is real is the lookup's to say. */
export const reference = filled(MAX_CHARACTERS.reference);
export const value = filled(MAX_CHARACTERS.value);

export const questions = z.array(filled(MAX_CHARACTERS.question)).max(5);

/** What the child is shown on a tap. */
export const tapLabel = filled(80).refine((label) => countWords(label) <= 4, "At most four words");
