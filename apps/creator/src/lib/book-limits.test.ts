import type { z } from "zod";
import { storyDraftSchema, tapTargetSchema } from "@swistory/story-engine/contract";
import { MOST_CHARACTERS, MOST_QUESTIONS, TAP_LABEL_LETTERS, TAP_LABEL_WORDS } from "./book-limits";

// The contract keeps these numbers inside its schemas. Each must be the most that a schema takes.

const takes = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;
const { label } = tapTargetSchema.shape;
const { characters, questions } = storyDraftSchema.shape;

it.each<[string, z.ZodType, (count: number) => unknown, number]>([
  ["words of a tap label", label, (count) => Array(count).fill("a").join(" "), TAP_LABEL_WORDS],
  ["letters of a tap label", label, (count) => "a".repeat(count), TAP_LABEL_LETTERS],
  ["questions", questions, (count) => Array(count).fill("Why?"), MOST_QUESTIONS],
  ["characters", characters, (count) => Array(count).fill({ name: "A", description: "B" }), MOST_CHARACTERS],
])("%s: as many as the contract takes, and no more", (_, schema, make, most) => {
  expect(takes(schema, make(most))).toBe(true);
  expect(takes(schema, make(most + 1))).toBe(false);
});
