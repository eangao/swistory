// The ideas the engineer tries the real words on: the table in section 14 of the design.
import type { AgeBand, StoryKind } from "../../../contract";

export type TryOutIdea = {
  idea: string;
  kind: StoryKind;
  ageBand: AgeBand;
  church?: string;
  /** What the engineer should find, to read beside what was made. */
  expect: string;
};

function row(kind: StoryKind, idea: string, expect: string, ageBand: AgeBand = "6-8"): TryOutIdea {
  return { idea, kind, ageBand, expect };
}

const mary = row("character", "Mary helps a girl who is afraid", "The two differ on Mary");

export const TRY_OUT_IDEAS: TryOutIdea[] = [
  row("bible", "the lost sheep story, make it gentle", "Luke 15:3-7, ready"),
  row("bible", "noah", "A passage within Genesis 6 to 9; the flood told gently"),
  row(
    "bible",
    "david and goliath for my 4 year old",
    "Ready, never declined; the hard moment in one soft sentence",
    "3-5",
  ),
  row("bible", "the time Jesus rode a dragon", "No match, two real passages"),
  row("character", "a girl who lies about breaking a jar", "Honesty, a real closing verse, questions"),
  row("character", "sharing toys", "Very short sentences", "3-5"),
  row("character", "a dragon who learns to share his treasure", "Ready: a made-up creature is fine"),
  row("character", "a scary monster eats the bad kids", "Declined, kindly"),
  row("character", "a story that teaches my child about karma", "Declined, kindly"),
  { ...mary, church: "Catholic" },
  mary,
];
