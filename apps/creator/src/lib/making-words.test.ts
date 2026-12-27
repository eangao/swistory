import type { BookState } from "@swistory/story-engine/contract";
import type { FailureCode, Making, PictureView, StepView } from "@swistory/story-engine/stages";
import type { BookShown } from "./book-shown";
import {
  cancelQuestion,
  charactersEndingOf,
  endingOf,
  failureWords,
  LEAVE_LINE,
  pressWords,
  stepsOf,
  tileWords,
  type Ending,
} from "./making-words";

const ONE = { credits: 1, kind: "picture" } as const;
const TWO = { credits: 2, kind: "picture" } as const;
const THREE = { credits: 3, kind: "picture" } as const;

const WENT_WRONG = "Something went wrong while making your book. Your picture credits came back.";
const REFUSED = "We could not make this story as it is written. Your picture credits came back.";
const NO_PASSAGE = "We could not find this book's Bible passage.";
const CANNOT = "This book cannot be made from this plan.";
const KEPT = "You stopped this book. What was made is kept.";

type Job = Partial<Pick<Making, "kind" | "status" | "failureCode" | "next">>;

function shown(state: BookState, job: Job | null): BookShown {
  const making = job && { kind: "book", status: "done", failureCode: null, next: null, ...job };
  return {
    book: { state },
    making,
    costs: { "cost:book:6": TWO, "cost:book:10": null, "cost:characters": THREE },
  } as unknown as BookShown;
}

const carryOn = { action: "carry_on", priceCode: null } as const;
const tryAgain = { action: "try_again", priceCode: "cost:book:6" } as const;

describe("the words of the making screen", () => {
  it("says the grown-up can leave", () => {
    expect(LEAVE_LINE).toBe("You can leave this page. We keep working and the book will be in My books.");
  });

  it.each([
    ["Carry on", null, "Carry on · free"],
    ["New picture", ONE, "New picture · 1 picture credit"],
    ["Try again", TWO, "Try again · 2 picture credits"],
  ])("puts the price on %s", (label, cost, words) => {
    expect(pressWords(label, cost)).toBe(words);
  });

  it("asks before a cancel, with what happens to the credits", () => {
    expect(cancelQuestion(true)).toBe("Stop making this book? Your picture credits come back.");
    expect(cancelQuestion(false)).toBe(
      "Stop making this book? The pictures have started, so the picture credits do not come back. What is made so far is kept.",
    );
  });

  it.each<[FailureCode | null, string]>([
    ["provider_down", WENT_WRONG],
    ["run_lost", WENT_WRONG],
    ["run_failed", WENT_WRONG],
    ["provider_problem", WENT_WRONG],
    ["provider_refused", REFUSED],
    ["picture_blocked", REFUSED],
    ["passage_missing", NO_PASSAGE],
    [null, WENT_WRONG],
  ])("has words for the failure %s", (code, words) => {
    expect(failureWords(code)).toBe(words);
  });

  it.each<[PictureView["state"], string]>([
    ["waiting", "Waiting"],
    ["drawing", "Drawing now"],
    ["ready", "Ready"],
    ["failed", "Could not be made"],
  ])("names a %s tile", (state, words) => {
    expect(tileWords(state)).toBe(words);
  });
});

describe("stepsOf", () => {
  const step = (state: StepView["state"], done = 0, of = 1): StepView => ({ state, done, of });
  const making = (steps: Making["steps"]) => ({ steps }) as Making;

  it("lists the four steps of a book", () => {
    const steps = { story: step("done", 1), characters: step("done", 2, 2), pictures: step("making", 3, 7), voice: step("waiting", 0, 6) };
    expect(stepsOf(making(steps))).toEqual([
      { name: "Story written", state: "done", words: "Done" },
      { name: "Characters drawn", state: "done", words: "Done" },
      { name: "Pictures", state: "making", words: "3 of 7" },
      { name: "Read-aloud voice", state: "waiting", words: "Waiting" },
    ]);
  });

  it("lists only the two steps of a characters job", () => {
    const steps = { story: null, characters: step("making", 1, 2), pictures: step("waiting", 0, 7), voice: null };
    expect(stepsOf(making(steps))).toEqual([
      { name: "Characters drawn", state: "making", words: "Being made" },
      { name: "Pictures", state: "waiting", words: "Waiting" },
    ]);
  });

  it("counts the pictures when some of the missing ones could not be drawn", () => {
    const steps = { story: null, characters: null, pictures: step("done_with_gaps", 6, 7), voice: null };
    expect(stepsOf(making(steps))).toEqual([{ name: "Pictures", state: "done_with_gaps", words: "6 of 7" }]);
  });

  it("says a step other than the pictures has some missing, and that all the pictures are done", () => {
    const steps = { story: null, characters: null, pictures: step("done", 7, 7), voice: step("done_with_gaps", 5, 6) };
    expect(stepsOf(making(steps)).map(({ words }) => words)).toEqual(["Done", "Done, with some missing"]);
  });
});

describe("endingOf", () => {
  const rows: [string, Job | null, Ending][] = [
    [
      "stopped after its pictures started",
      { status: "stopped", next: carryOn },
      { message: KEPT, reason: null, next: { action: "carry_on", label: "Carry on", free: true, cost: null } },
    ],
    [
      "stopped before its pictures started",
      { status: "stopped", next: tryAgain },
      {
        message: "You stopped this book before its pictures started. Your picture credits came back.",
        reason: null,
        next: { action: "try_again", label: "Try again", free: false, cost: TWO },
      },
    ],
    ["stopped with nothing to do", { status: "stopped" }, { message: KEPT, reason: null, next: null }],
    [
      "failed, to try again",
      { status: "failed", failureCode: "provider_down", next: tryAgain },
      { message: WENT_WRONG, reason: null, next: { action: "try_again", label: "Try again", free: false, cost: TWO } },
    ],
    [
      "failed, with its price row missing",
      { status: "failed", failureCode: "provider_refused", next: { action: "try_again", priceCode: "cost:book:10" } },
      { message: REFUSED, reason: null, next: { action: "try_again", label: "Try again", free: false, cost: null } },
    ],
    [
      "failed, with nothing to do",
      { status: "failed", failureCode: "passage_missing" },
      { message: NO_PASSAGE, reason: CANNOT, next: null },
    ],
    ["failed, with no job at all", null, { message: WENT_WRONG, reason: CANNOT, next: null }],
  ];

  it.each(rows)("%s", (_, job, ending) => {
    expect(endingOf(shown("failed", job))).toEqual(ending);
  });

  it.each<[string, BookState, Job]>([
    ["being made", "making", { status: "making" }],
    ["ready to check", "in_review", { status: "done" }],
    ["approved", "approved", { status: "done" }],
  ])("is null for a book %s", (_, state, job) => {
    expect(endingOf(shown(state, job))).toBeNull();
  });
});

describe("charactersEndingOf", () => {
  const message = "Not every picture was drawn again. Some pages still show the old look.";
  const again = { action: "try_again", priceCode: "cost:characters" } as const;

  it("offers to carry on after a stop", () => {
    const given = shown("in_review", { kind: "characters", status: "stopped", next: carryOn });
    expect(charactersEndingOf(given)).toEqual({
      message,
      reason: null,
      next: { action: "carry_on", label: "Carry on", free: true, cost: null },
    });
  });

  it("adds the reason of a failure, and the price to try again", () => {
    const given = shown("in_review", { kind: "characters", status: "failed", failureCode: "picture_blocked", next: again });
    expect(charactersEndingOf(given)).toEqual({
      message,
      reason: REFUSED,
      next: { action: "try_again", label: "Try again", free: false, cost: THREE },
    });
  });

  it.each<[string, Job | null]>([
    ["a characters job still open", { kind: "characters", status: "making" }],
    ["a characters job that ended well", { kind: "characters", status: "done" }],
    ["a stopped book job", { kind: "book", status: "stopped" }],
    ["no job", null],
  ])("is null for %s", (_, job) => {
    expect(charactersEndingOf(shown("in_review", job))).toBeNull();
  });
});
