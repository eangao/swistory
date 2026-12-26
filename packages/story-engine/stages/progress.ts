import { z } from "zod";
import { characterSchema, narrationSchema } from "../contract";
import { failureCode } from "./failures";

// The shape of jobs.progress. It is parsed on every read, as the column itself holds any JSON.

export const partKind = z.enum(["story", "check", "words", "character", "cover", "page", "voice"]);
export type PartKind = z.infer<typeof partKind>;

export const partState = z.enum(["waiting", "making", "done", "failed", "blocked"]);
export type PartState = z.infer<typeof partState>;

/** A book has one of each of these, so they carry no number. */
const UNNUMBERED: readonly PartKind[] = ["story", "check", "cover"];

const partSchema = z
  .object({
    kind: partKind,
    /** The page's or the character's position. */
    number: z.number().int().min(1).nullable(),
    state: partState,
    code: failureCode.nullable(),
  })
  .refine((part) => (part.number === null) === UNNUMBERED.includes(part.kind), {
    path: ["number"],
    message: "Only a page or a character part has a number",
  });
export type Part = z.infer<typeof partSchema>;

const characterChangeSchema = z.object({
  position: z.number().int().min(1),
  name: characterSchema.shape.name,
  description: characterSchema.shape.description,
});
export type CharacterChange = z.infer<typeof characterChangeSchema>;

export const progressSchema = z.object({
  /** Only a `book` job is ever missing_pictures. */
  mode: z.enum(["whole", "missing_pictures"]),
  parts: z.array(partSchema),
  /** Read when the job starts, so one book never mixes two voices. */
  voiceId: narrationSchema.shape.voiceId,
  picturesStarted: z.boolean(),
  /** The job that was charged: this one, or on a carry on the first. Null when nothing was. */
  chargedJobId: z.uuid().nullable(),
  resumes: z.number().int().min(0),
  /** New names and looks, kept here until the new picture of each is saved. */
  changes: z.array(characterChangeSchema),
});
export type Progress = z.infer<typeof progressSchema>;

export const readProgress = (value: unknown): Progress => progressSchema.parse(value);

export const newPart = (kind: PartKind, number: number | null = null): Part => ({
  kind,
  number,
  state: "waiting",
  code: null,
});
