import type { BookState } from "@swistory/story-engine/contract";
import type { Making, OpenParts, StepView } from "@swistory/story-engine/stages";
import { canCheckEarly, hasOpenJob, isBeingMade, screenOf, type BookShown } from "./book-shown";

type Job = { kind?: Making["kind"]; mode?: Making["mode"]; status: Making["status"]; story?: StepView["state"] | null };
type Given = { state: BookState; pages?: number; job?: Job; open?: "cover" | "page" };

function shown({ state, pages = 2, job, open }: Given): BookShown {
  const story = job?.story ? { state: job.story, done: 0, of: 1 } : null;
  const making = job && { kind: job.kind ?? "book", mode: job.mode ?? "whole", status: job.status, steps: { story } };
  const parts = {
    cover: { open: open === "cover" ? "cover" : null },
    pages: [{ open: null }, { open: open === "page" ? "narration" : null }],
  };
  return {
    book: { state, pages: Array.from({ length: pages }) },
    making: making ?? null,
    parts: parts as OpenParts,
  } as unknown as BookShown;
}

type Row = [string, Given, "making" | "review", "making" | "review"];

// Section 5 of the design: the screen with no `check`, and with it.
const rows: Row[] = [
  ["being made, the story not written", { state: "making", pages: 0, job: { status: "making", story: "making" } }, "making", "making"],
  ["being made, the story being checked", { state: "making", job: { status: "making", story: "making" } }, "making", "making"],
  ["being made, the story done", { state: "making", job: { status: "making", story: "done" } }, "making", "review"],
  ["being made, the story done with gaps", { state: "making", job: { status: "making", story: "done_with_gaps" } }, "making", "review"],
  ["stopped", { state: "failed", job: { status: "stopped", story: "done" } }, "making", "making"],
  ["failed", { state: "failed", job: { status: "failed", story: "done" } }, "making", "making"],
  ["ready to check with a characters job open", { state: "in_review", job: { kind: "characters", status: "making" } }, "making", "review"],
  ["approved with a characters job open", { state: "approved", job: { kind: "characters", status: "making" } }, "making", "review"],
  ["ready to check after a characters job stopped", { state: "in_review", job: { kind: "characters", status: "stopped" } }, "review", "review"],
  ["ready to check after a characters job failed", { state: "in_review", job: { kind: "characters", status: "failed" } }, "review", "review"],
  ["ready to check with the missing pictures being drawn", { state: "in_review", job: { mode: "missing_pictures", status: "making" } }, "review", "review"],
  ["ready to check", { state: "in_review", job: { status: "done" } }, "review", "review"],
  ["approved", { state: "approved" }, "review", "review"],
];

describe("screenOf", () => {
  it.each(rows)("%s", (_, given, without, withCheck) => {
    expect(screenOf(shown(given), { check: false })).toBe(without);
    expect(screenOf(shown(given), { check: true })).toBe(withCheck);
  });
});

describe("hasOpenJob", () => {
  it.each<[string, Given, boolean]>([
    ["a book being made", { state: "making", job: { status: "making" } }, true],
    ["a cover being drawn", { state: "in_review", open: "cover" }, true],
    ["a page with a job, its narration too", { state: "in_review", open: "page" }, true],
    ["a finished job", { state: "in_review", job: { status: "done" } }, false],
    ["a stopped job", { state: "failed", job: { status: "stopped" } }, false],
    ["no job", { state: "approved" }, false],
  ])("%s", (_, given, expected) => {
    expect(hasOpenJob(shown(given))).toBe(expected);
  });
});

describe("isBeingMade and canCheckEarly", () => {
  it.each<[string, Given, boolean, boolean]>([
    ["no story yet", { state: "making", pages: 0, job: { status: "making", story: "waiting" } }, true, false],
    ["pages of the story, still being checked", { state: "making", job: { status: "making", story: "making" } }, true, false],
    ["the story done", { state: "making", job: { status: "making", story: "done" } }, true, true],
    ["a characters job", { state: "in_review", job: { kind: "characters", status: "making" } }, true, true],
    ["a characters job that ended", { state: "in_review", job: { kind: "characters", status: "done" } }, false, false],
    ["a missing pictures job", { state: "in_review", job: { mode: "missing_pictures", status: "making" } }, false, false],
    ["a stopped book", { state: "failed", job: { status: "stopped", story: "done" } }, false, false],
  ])("%s", (_, given, beingMade, early) => {
    expect(isBeingMade(shown(given))).toBe(beingMade);
    expect(canCheckEarly(shown(given))).toBe(early);
  });
});
