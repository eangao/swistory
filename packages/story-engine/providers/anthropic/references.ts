import { lookUpClosingVerse, lookUpPassage, type Reason } from "../../bible";
import type { Translation } from "../../contract";

export type Proof =
  | {
      found: true;
      /** The lookup's tidy form. */
      reference: string;
    }
  | { found: false; problem: string };

// Whichever of the two an account reads, the reference holds.
const BIBLES: Translation[] = ["web", "kjv"];

/** What the model is told. Every other reason is "no such verse". */
const PROBLEMS: Partial<Record<Reason, string>> = {
  too_long: "too long: choose one part of it",
  not_a_closing_verse: "must be one to three verses next to each other",
  not_in_our_bibles: "not in the 66 books we use",
};

/** Real only when both of our Bibles have it. */
export async function proveReference(reference: string, options: { closing?: boolean } = {}): Promise<Proof> {
  const lookUp = options.closing ? lookUpClosingVerse : lookUpPassage;
  let tidy = reference;
  for (const translation of BIBLES) {
    const answer = await lookUp(reference, translation);
    if (!answer.found) return { found: false, problem: PROBLEMS[answer.reason] ?? "no such verse" };
    tidy = answer.reference;
  }
  return { found: true, reference: tidy };
}
