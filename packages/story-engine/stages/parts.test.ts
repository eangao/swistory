import { ProviderError, type ProviderErrorCode } from "../providers";
import type { Book, Page } from "../contract";
import { sampleBook, SAMPLE_VOICE_ID } from "../sample/book/sample-book";
import { codeOf, failureCode, failureOf } from "./failures";
import {
  bookPrice,
  isMissing,
  isPictureFree,
  judge,
  missingPictures,
  nextBookJob,
  nextCharactersJob,
  overlaps,
  partsAfterStory,
  partsLeft,
  phaseOf,
  PHASES,
  touchOf,
  type PastJob,
} from "./parts";
import { newPart, type Part, type PartKind, type PartState, type Progress } from "./progress";

const voice = SAMPLE_VOICE_ID;
const done = (kind: PartKind, number: number | null = null): Part => ({ ...newPart(kind, number), state: "done" });
const part = (kind: PartKind, number: number | null, state: PartState, code: Part["code"] = null): Part => ({
  kind,
  number,
  state,
  code,
});
const names = (parts: Part[]) => parts.map((p) => (p.number === null ? p.kind : `${p.kind}:${p.number}`));

const whole: Book = sampleBook;
const characterBook: Book = {
  ...sampleBook,
  kind: "character",
  scriptureRef: null,
  faithfulness: null,
  value: "Kindness",
  closingVerseRef: "Ephesians 4:32",
};
const unwritten = (book: Book, state: Book["state"] = "draft"): Book => ({
  ...book,
  state,
  title: "",
  faithfulness: null,
  pages: [],
  characters: [],
  cover: { ...book.cover, art: null, artState: "waiting", approved: false },
});
const withPage = (book: Book, pageNumber: number, change: Partial<Page>): Book => ({
  ...book,
  pages: book.pages.map((page) => (page.pageNumber === pageNumber ? { ...page, ...change } : page)),
});

const progress = (parts: Part[], more: Partial<Progress> = {}): Progress => ({
  mode: "whole",
  parts,
  voiceId: voice,
  picturesStarted: false,
  chargedJobId: null,
  resumes: 0,
  changes: [],
  ...more,
});
const past = (parts: Part[], more: Partial<PastJob> = {}, extra: Partial<Progress> = {}): PastJob => ({
  id: "00000000-0000-4000-8000-000000000001",
  kind: "book",
  state: "failed",
  failureCode: "provider_down",
  pageId: null,
  progress: progress(parts, extra),
  ...more,
});
const charged = "00000000-0000-4000-8000-0000000000aa";

describe("failures", () => {
  it("lists the seven codes", () => {
    expect(failureCode.options).toEqual([
      "passage_missing",
      "provider_down",
      "provider_refused",
      "provider_problem",
      "picture_blocked",
      "run_lost",
      "run_failed",
    ]);
  });

  it.each<[ProviderErrorCode, string]>([
    ["provider_unavailable", "provider_down"],
    ["provider_refused", "provider_refused"],
    ["provider_error", "provider_problem"],
    ["provider_timeout", "provider_problem"],
    ["invalid_output", "provider_problem"],
    ["job_ended", "provider_problem"],
  ])("turns %s into %s", (code, expected) => {
    expect(failureOf(new ProviderError(code, "words"))).toBe(expected);
  });

  it("names an error by the first code it or its causes carry, never by its message", () => {
    const cause = Object.assign(new Error("Key (idea)=(the lost sheep story) exists"), { code: "23505" });
    expect(codeOf(new Error("insert failed: the lost sheep story", { cause }))).toBe("23505");
    expect(codeOf(new ProviderError("provider_refused", "the lost sheep story"))).toBe("provider_refused");
  });

  it("falls back to the class name, then to unknown", () => {
    expect(codeOf(new TypeError("the lost sheep story"))).toBe("TypeError");
    expect(codeOf("the lost sheep story")).toBe("unknown");
    expect(codeOf(undefined)).toBe("unknown");
  });

  it("stops on a cause that loops", () => {
    const error = new RangeError("x");
    error.cause = error;
    expect(codeOf(error)).toBe("RangeError");
  });
});

describe("phases and prices", () => {
  it("orders the phases and places each part", () => {
    expect(PHASES).toEqual(["story", "characters", "cover", "pictures", "voice"]);
    const kinds: PartKind[] = ["story", "check", "words", "character", "cover", "page", "voice"];
    expect(kinds.map((kind) => phaseOf(newPart(kind, 1)))).toEqual([
      "story",
      "story",
      "story",
      "characters",
      "cover",
      "pictures",
      "voice",
    ]);
  });

  it("prices a book by its pages", () => {
    expect([6, 10, 14].map((n) => bookPrice(n as 6 | 10 | 14))).toEqual([
      "cost:book:6",
      "cost:book:10",
      "cost:book:14",
    ]);
  });
});

describe("what is left", () => {
  it("is the story and its check for a draft Bible book, the story alone for a character book", () => {
    expect(partsLeft(unwritten(whole), voice)).toEqual([newPart("story"), newPart("check")]);
    expect(names(partsLeft(unwritten(characterBook), voice))).toEqual(["story"]);
  });

  it("is nothing for a whole book", () => {
    expect(partsLeft(whole, voice)).toEqual([]);
    expect(partsLeft(characterBook, voice)).toEqual([]);
  });

  it("is the check first, then what is missing, in order", () => {
    const [first, second] = whole.characters;
    let book: Book = {
      ...whole,
      faithfulness: null,
      characters: [
        { ...second!, referenceState: "failed" },
        { ...first!, referenceState: "waiting" },
      ],
      cover: { ...whole.cover, artState: "blocked" },
    };
    book = withPage(book, 2, { pictureState: "making" });
    book = withPage(book, 3, { narrations: [] });
    book = withPage(book, 4, { narrations: [{ ...whole.pages[3]!.narrations[0]!, stale: true }] });
    expect(names(partsLeft(book, voice))).toEqual([
      "check",
      "character:1",
      "character:2",
      "cover",
      "page:2",
      "voice:3",
      "voice:4",
    ]);
  });

  it("counts a voice as missing when there is none in this voice that is not stale", () => {
    const page = whole.pages[0]!;
    expect(isMissing.narration(page, voice)).toBe(false);
    expect(isMissing.narration(page, "another")).toBe(true);
    expect(isMissing.narration({ ...page, narrations: [] }, voice)).toBe(true);
    expect(isMissing.narration({ ...page, narrations: [{ ...page.narrations[0]!, stale: true }] }, voice)).toBe(true);
  });

  it("adds after the story every picture and voice that is not there, and no story or check", () => {
    const written: Book = {
      ...whole,
      faithfulness: null,
      characters: whole.characters.map((c) => ({ ...c, reference: null, referenceState: "waiting" })),
      cover: { ...whole.cover, art: null, artState: "waiting" },
      pages: whole.pages.slice(0, 2).map((p) => ({ ...p, pictureState: "waiting", narrations: [] })),
    };
    expect(names(partsAfterStory(written, voice))).toEqual([
      "character:1",
      "character:2",
      "cover",
      "page:1",
      "page:2",
      "voice:1",
      "voice:2",
    ]);
  });

  it("lists the pictures that are not ready, cover first", () => {
    const book = withPage(withPage(whole, 5, { pictureState: "blocked" }), 2, { pictureState: "failed" });
    expect(names(missingPictures({ ...book, cover: { ...book.cover, artState: "failed" } }))).toEqual([
      "cover",
      "page:2",
      "page:5",
    ]);
    expect(missingPictures(whole)).toEqual([]);
  });
});

describe("the next book job", () => {
  const failed: Book = { ...withPage(whole, 2, { pictureState: "failed" }), state: "failed" };
  const storyDone = [done("story"), done("check")];

  it("is new and priced for a draft", () => {
    expect(nextBookJob(unwritten(whole), null, voice)).toEqual({
      action: "new",
      parts: [newPart("story"), newPart("check")],
      priceCode: "cost:book:6",
      chargedJobId: null,
      picturesStarted: false,
      changes: [],
    });
  });

  it("carries on free after a cancel that came once pictures had started", () => {
    const last = past(storyDone, { state: "cancelled", failureCode: null }, { picturesStarted: true, chargedJobId: charged });
    expect(nextBookJob(failed, last, voice)).toEqual({
      action: "carry_on",
      parts: [newPart("page", 2)],
      priceCode: null,
      chargedJobId: charged,
      picturesStarted: true,
      changes: [],
    });
  });

  it.each([
    ["a cancel before pictures", { state: "cancelled" as const, failureCode: null }, false],
    ["a failure after pictures", { state: "failed" as const }, true],
  ])("tries again, priced, after %s", (_name, more, picturesStarted) => {
    const last = past(storyDone, more, { picturesStarted, chargedJobId: charged });
    expect(nextBookJob(failed, last, voice)).toEqual({
      action: "try_again",
      parts: [newPart("page", 2)],
      priceCode: "cost:book:6",
      chargedJobId: null,
      picturesStarted: false,
      changes: [],
    });
  });

  it("charges nothing when nothing is left", () => {
    const book: Book = { ...whole, state: "failed" };
    expect(nextBookJob(book, past(storyDone, {}, { chargedJobId: charged }), voice)).toMatchObject({
      action: "try_again",
      parts: [],
      priceCode: null,
      chargedJobId: null,
    });
    const cancelled = past(storyDone, { state: "cancelled" }, { picturesStarted: true, chargedJobId: charged });
    expect(nextBookJob(book, cancelled, voice)).toMatchObject({
      action: "carry_on",
      parts: [],
      priceCode: null,
      chargedJobId: charged,
    });
  });

  it("is refused after a missing passage, and in any other state", () => {
    expect(nextBookJob(failed, past(storyDone, { failureCode: "passage_missing" }), voice)).toBeNull();
    for (const state of ["making", "in_review", "approved"] as const) {
      expect(nextBookJob({ ...whole, state }, null, voice)).toBeNull();
    }
  });

  it.each([
    ["blocked", part("character", 1, "blocked", "picture_blocked")],
    ["refused", part("character", 1, "failed", "provider_refused")],
  ])("writes a new story from the same plan after a character was %s", (_name, character) => {
    const last = past([...storyDone, character]);
    expect(names(nextBookJob(failed, last, voice)!.parts)).toEqual(["story", "check"]);
    const book: Book = { ...characterBook, state: "failed" };
    expect(names(nextBookJob(book, past([done("story"), character]), voice)!.parts)).toEqual(["story"]);
  });

  it.each([
    ["blocked", part("character", 1, "blocked", "picture_blocked")],
    ["refused", part("character", 1, "failed", "provider_refused")],
  ])("carries on with the saved story after a cancel, though a character was %s", (_name, character) => {
    const book: Book = {
      ...failed,
      characters: whole.characters.map((c) => ({ ...c, reference: null, referenceState: "waiting" })),
    };
    const last = past(
      [...storyDone, character, newPart("character", 2)],
      { state: "cancelled", failureCode: null },
      { picturesStarted: true, chargedJobId: charged },
    );
    const next = nextBookJob(book, last, voice)!;
    expect(next).toMatchObject({ action: "carry_on", priceCode: null, chargedJobId: charged });
    expect(names(next.parts)).toEqual(["character:1", "character:2", "page:2"]);
  });

  it("writes the new story still, when the job that was to write it ended before saving it", () => {
    for (const state of ["waiting", "making", "failed"] as const) {
      const last = past([part("story", null, state), newPart("check")], { state: "cancelled", failureCode: null });
      expect(names(nextBookJob(failed, last, voice)!.parts)).toEqual(["story", "check"]);
    }
  });

  it("keeps the story after an outage on a character, and after a job with no story part", () => {
    const outage = past([...storyDone, part("character", 1, "failed", "provider_down")]);
    expect(names(nextBookJob(failed, outage, voice)!.parts)).toEqual(["page:2"]);
    const noStory = past([part("page", 2, "failed", "provider_down")]);
    expect(names(nextBookJob(failed, noStory, voice)!.parts)).toEqual(["page:2"]);
  });
});

describe("the next characters job", () => {
  const changes = [{ position: 1, name: "Ben", description: "A tall shepherd." }];
  const parts = [done("character", 1), part("cover", null, "failed", "provider_down"), newPart("page", 1)];
  const last = (state: PastJob["state"], picturesStarted: boolean) =>
    past(parts, { kind: "characters", state }, { picturesStarted, chargedJobId: charged, changes });

  it("carries on free, keeping what is done", () => {
    expect(nextCharactersJob(last("cancelled", true))).toEqual({
      action: "carry_on",
      parts: [done("character", 1), newPart("cover"), newPart("page", 1)],
      priceCode: null,
      chargedJobId: charged,
      picturesStarted: true,
      changes,
    });
  });

  it.each([
    ["failed", "failed", true],
    ["cancelled before pictures", "cancelled", false],
  ] as const)("tries everything again, priced, when %s", (_name, state, picturesStarted) => {
    expect(nextCharactersJob(last(state, picturesStarted))).toEqual({
      action: "try_again",
      parts: [newPart("character", 1), newPart("cover"), newPart("page", 1)],
      priceCode: "cost:characters",
      chargedJobId: null,
      picturesStarted: false,
      changes,
    });
  });

  it("is nothing when done, open, or never made", () => {
    for (const state of ["done", "queued", "running"] as const) {
      expect(nextCharactersJob(last(state, true))).toBeNull();
    }
    expect(nextCharactersJob(null)).toBeNull();
  });
});

describe("what a job touches", () => {
  const job = (kind: PastJob["kind"], parts: Part[], pageId: string | null = null, mode: Progress["mode"] = "whole") => ({
    kind,
    pageId,
    progress: progress(parts, { mode }),
  });

  it("is everything for a whole book and for characters", () => {
    expect(touchOf(job("book", []))).toBe("everything");
    expect(touchOf(job("characters", []))).toBe("everything");
  });

  it("is the listed pictures for missing pictures", () => {
    const parts = [newPart("cover"), newPart("page", 2), newPart("page", 5)];
    expect(touchOf(job("book", parts, null, "missing_pictures"))).toEqual({ cover: true, pages: [2, 5] });
  });

  it("is the page or the cover for a single part", () => {
    expect(touchOf(job("page_picture", [newPart("page", 3)], "p"))).toEqual({ cover: false, pages: [3] });
    expect(touchOf(job("page_words", [newPart("words", 4), newPart("voice", 4)], "p"))).toEqual({
      cover: false,
      pages: [4],
    });
    expect(touchOf(job("cover", [newPart("cover")]))).toEqual({ cover: true, pages: [] });
    expect(touchOf(job("narration", [newPart("voice", 2)], "p"))).toEqual({ cover: false, pages: [2] });
    expect(touchOf(job("narration", [newPart("voice", 2)]))).toEqual({ cover: false, pages: "all" });
  });

  it.each([
    ["everything", { cover: false, pages: [] }, true],
    [{ cover: true, pages: [] }, "everything", true],
    [{ cover: true, pages: [] }, { cover: true, pages: [1] }, true],
    [{ cover: true, pages: [] }, { cover: false, pages: "all" }, false],
    [{ cover: false, pages: [1, 2] }, { cover: false, pages: [2] }, true],
    [{ cover: false, pages: [1] }, { cover: false, pages: [2] }, false],
    [{ cover: false, pages: "all" }, { cover: false, pages: [2] }, true],
    [{ cover: false, pages: [2] }, { cover: false, pages: "all" }, true],
    [{ cover: false, pages: "all" }, { cover: false, pages: "all" }, true],
  ] as const)("overlaps %j and %j: %s", (a, b, expected) => {
    expect(overlaps(a as never, b as never)).toBe(expected);
  });
});

describe("a free new picture", () => {
  const characters = (state: PastJob["state"], parts: Part[]) => past(parts, { kind: "characters", state });
  const undrawn = characters("done", [
    part("cover", null, "failed", "provider_down"),
    part("page", 2, "blocked", "picture_blocked"),
    done("page", 3),
  ]);

  it("is free when there is no ready picture", () => {
    expect(isPictureFree(withPage(whole, 2, { pictureState: "failed" }), 2, [])).toBe(true);
    expect(isPictureFree({ ...whole, cover: { ...whole.cover, artState: "waiting" } }, "cover", [])).toBe(true);
  });

  it("is free for what a finished characters job left undrawn", () => {
    expect(isPictureFree(whole, "cover", [undrawn])).toBe(true);
    expect(isPictureFree(whole, 2, [undrawn])).toBe(true);
    expect(isPictureFree(whole, 3, [undrawn])).toBe(false);
    expect(isPictureFree(whole, 4, [undrawn])).toBe(false);
    expect(isPictureFree(whole, 2, [])).toBe(false);
  });

  it("is charged once a newer job drew it", () => {
    const newer = past([done("page", 2)], { kind: "page_picture", state: "done" });
    expect(isPictureFree(whole, 2, [newer, undrawn])).toBe(false);
  });

  it.each(["failed", "cancelled"] as const)("is charged for what a %s characters job left alone", (state) => {
    const left = characters(state, [part("page", 2, "failed", "provider_down"), part("cover", null, "blocked")]);
    expect(isPictureFree(whole, 2, [left])).toBe(false);
    expect(isPictureFree(whole, "cover", [left])).toBe(false);
  });

  it("looks past a cancelled characters job to the finished one", () => {
    const cancelled = characters("cancelled", [newPart("page", 2)]);
    expect(isPictureFree(whole, 2, [cancelled, undrawn])).toBe(true);
  });
});

describe("judging a phase", () => {
  const judged = (
    phase: (typeof PHASES)[number],
    kind: PastJob["kind"],
    parts: Part[],
    readyPages = 0,
    mode: Progress["mode"] = "whole",
  ) => judge(phase, { kind, progress: progress(parts, { mode }) }, readyPages);
  const down = (kind: PartKind, number: number | null = null) => part(kind, number, "failed", "provider_down");
  const blocked = (kind: PartKind, number: number | null = null) => part(kind, number, "blocked");

  it("fails the job when the story, the check, or new words fail", () => {
    expect(judged("story", "book", [down("story")])).toBe("provider_down");
    expect(judged("story", "book", [done("story"), down("check")])).toBe("provider_down");
    expect(judged("story", "page_words", [down("words", 1)])).toBe("provider_down");
    expect(judged("story", "book", [done("story")])).toBeNull();
  });

  it("falls back to run_failed for a failed part with no code", () => {
    expect(judged("story", "book", [part("story", null, "failed")])).toBe("run_failed");
  });

  it("fails the job when any character fails or is blocked", () => {
    expect(judged("characters", "book", [done("character", 1), down("character", 2)])).toBe("provider_down");
    expect(judged("characters", "characters", [blocked("character", 1)])).toBe("picture_blocked");
    expect(judged("characters", "book", [done("character", 1)])).toBeNull();
  });

  it("fails on the cover only when the cover is the job", () => {
    expect(judged("cover", "cover", [down("cover")])).toBe("provider_down");
    expect(judged("cover", "book", [down("cover")])).toBeNull();
    expect(judged("cover", "characters", [down("cover")])).toBeNull();
    expect(judged("cover", "cover", [done("cover")])).toBeNull();
  });

  it("fails a whole book only when no page is ready, with the first failed page's code", () => {
    const pages = [blocked("page", 1), down("page", 2)];
    expect(judged("pictures", "book", pages, 0)).toBe("picture_blocked");
    expect(judged("pictures", "book", pages, 1)).toBeNull();
  });

  it("fails a characters job only when no page was drawn", () => {
    expect(judged("pictures", "characters", [down("page", 1)], 6)).toBe("provider_down");
    expect(judged("pictures", "characters", [down("page", 1), done("page", 2)], 6)).toBeNull();
  });

  it("fails a single page picture that fails", () => {
    expect(judged("pictures", "page_picture", [down("page", 1)], 6)).toBe("provider_down");
    expect(judged("pictures", "page_picture", [done("page", 1)], 6)).toBeNull();
  });

  it("fails missing pictures only when none could be made", () => {
    const none = [down("cover"), blocked("page", 2)];
    expect(judged("pictures", "book", none, 5, "missing_pictures")).toBe("provider_down");
    expect(judged("pictures", "book", [down("cover"), done("page", 2)], 5, "missing_pictures")).toBeNull();
    expect(judged("cover", "book", [down("cover")], 5, "missing_pictures")).toBeNull();
  });

  it("fails on voice only for a narration job with no page read", () => {
    expect(judged("voice", "narration", [down("voice", 1), down("voice", 2)])).toBe("provider_down");
    expect(judged("voice", "narration", [down("voice", 1), done("voice", 2)])).toBeNull();
    expect(judged("voice", "book", [down("voice", 1)])).toBeNull();
    expect(judged("voice", "page_words", [down("voice", 1)])).toBeNull();
  });
});
