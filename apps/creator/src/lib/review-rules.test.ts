import type { JobKind } from "@swistory/shared/db/values";
import type { BookState } from "@swistory/story-engine/contract";
import type { PictureView } from "@swistory/story-engine/stages";
import { shownBook } from "@/testing/shown";
import type { BookShown } from "./book-shown";
import {
  approveAllHint,
  approveCoverHint,
  approveHint,
  canApproveAll,
  canApproveCover,
  canApprovePage,
  canChange,
  canChangeCover,
  coverLabel,
  firstToCheck,
  isPictureComing,
  lastTryWords,
  needsTitle,
  needsVoices,
  newPictureCost,
  pageLabel,
  progressOf,
  START_WORDS,
  type PartLabel,
} from "./review-rules";

const ONE = { credits: 1, kind: "picture" } as const;
const TWO = { credits: 2, kind: "picture" } as const;
const file = { key: "a", url: "https://files.test/a" };

type Voice = { voiceId: string; stale: boolean };
type GivenPage = {
  picture?: "ready" | "waiting" | "making" | "failed" | "blocked";
  approved?: boolean;
  open?: JobKind | null;
  making?: PictureView["state"];
  narrations?: Voice[];
  free?: boolean;
};
type GivenCover = {
  art?: GivenPage["picture"];
  titled?: boolean;
  approved?: boolean;
  open?: JobKind | null;
  making?: PictureView["state"];
  free?: boolean;
};
type Given = {
  state?: BookState;
  /** An open job of the whole book or of the characters. */
  whole?: "book" | "characters";
  pages?: GivenPage[];
  cover?: GivenCover;
};

const fresh = [{ voiceId: "a", stale: false }];

function shown({ state, whole, pages = [{}, {}], cover = {} }: Given = {}): BookShown {
  const { art = "ready", titled = true, approved = false } = cover;
  return {
    book: {
      state: state ?? (whole === "book" ? "making" : "in_review"),
      cover: { artState: art, art: art === "ready" ? file : null, titled: titled ? file : null, approved },
      pages: pages.map(({ picture = "ready", approved = false, narrations = fresh }, index) => ({
        pageNumber: index + 1,
        pictureState: picture,
        picture: picture === "ready" ? file : null,
        approved,
        narrations,
      })),
    },
    making: whole
      ? {
          kind: whole,
          status: "making",
          cover: { state: cover.making ?? "ready" },
          pages: pages.map(({ making = "ready" }, index) => ({ pageNumber: index + 1, state: making })),
        }
      : null,
    parts: {
      cover: { open: cover.open ?? (whole ?? null), newPictureFree: cover.free ?? false },
      pages: pages.map(({ open, free = false }) => ({ open: open ?? whole ?? null, newPictureFree: free })),
    },
    costs: { "cost:new_picture": ONE, "cost:new_cover": TWO },
  } as unknown as BookShown;
}

const onePage = (page: GivenPage, rest: Given = {}) => shown({ ...rest, pages: [page] });

describe("pageLabel", () => {
  const rows: [string, GivenPage, Given, PartLabel][] = [
    ["a ready picture", {}, {}, "To check"],
    ["an approved page", { approved: true }, {}, "Approved"],
    ["no picture and no job", { picture: "failed" }, {}, "Could not be made"],
    ["a blocked picture", { picture: "blocked" }, {}, "Could not be made"],
    ["a picture a stop left waiting", { picture: "waiting" }, {}, "Could not be made"],
    ["a new picture", { approved: true, open: "page_picture" }, {}, "Being made"],
    ["new words", { open: "page_words" }, {}, "Being made"],
    ["the missing pictures", { picture: "waiting", open: "book" }, {}, "Being made"],
    ["a narration", { approved: true, open: "narration" }, {}, "Approved"],
    ["the book being made, waiting", { picture: "waiting", making: "waiting" }, { whole: "book" }, "Being made"],
    ["the book being made, drawing", { picture: "making", making: "drawing" }, { whole: "book" }, "Being made"],
    ["the book being made, ready", {}, { whole: "book" }, "To check"],
    ["the book being made, approved early", { approved: true }, { whole: "book" }, "Approved"],
    ["the book being made, failed", { picture: "failed", making: "failed" }, { whole: "book" }, "Could not be made"],
    ["characters redrawn, to come", { approved: true, making: "waiting" }, { whole: "characters" }, "Being made"],
    ["characters redrawn, drawn", {}, { whole: "characters" }, "To check"],
    ["characters redrawn, the old picture kept", { making: "failed" }, { whole: "characters" }, "To check"],
  ];

  it.each(rows)("%s", (_, page, rest, label) => {
    expect(pageLabel(onePage(page, rest), 1)).toBe(label);
  });
});

describe("coverLabel", () => {
  const rows: [string, GivenCover, Given, PartLabel][] = [
    ["ready art", {}, {}, "To check"],
    ["approved", { approved: true }, {}, "Approved"],
    ["no art", { art: "failed" }, {}, "Could not be made"],
    ["a new cover picture", { open: "cover" }, {}, "Being made"],
    ["the missing pictures", { art: "waiting", open: "book" }, {}, "Being made"],
    ["the book being made, waiting", { art: "waiting", making: "waiting" }, { whole: "book" }, "Being made"],
    ["the book being made, ready", {}, { whole: "book" }, "To check"],
    ["characters redrawn, drawing", { making: "drawing" }, { whole: "characters" }, "Being made"],
  ];

  it.each(rows)("%s", (_, cover, rest, label) => {
    expect(coverLabel(shown({ ...rest, cover }))).toBe(label);
  });
});

describe("progressOf", () => {
  it("counts the cover as one", () => {
    expect(progressOf(shown())).toEqual({ approved: 0, of: 3 });
    expect(progressOf(shown({ cover: { approved: true }, pages: [{ approved: true }, {}] }))).toEqual({ approved: 2, of: 3 });
  });
});

describe("firstToCheck", () => {
  const done = { approved: true };
  const book = shown({ pages: [done, {}, done, {}, { picture: "failed" }] });

  it.each<[number | undefined, number]>([
    [undefined, 2],
    [2, 4],
    [4, 2],
    [5, 2],
  ])("after %s is page %s", (after, page) => {
    expect(firstToCheck(book, after)).toBe(page);
  });

  it("comes back to the page it started from when that is the only one", () => {
    expect(firstToCheck(shown({ pages: [done, {}] }), 2)).toBe(2);
  });

  it("is null when there is none", () => {
    expect(firstToCheck(shown({ pages: [done, done] }))).toBeNull();
    expect(firstToCheck(shown({ pages: [] }))).toBeNull();
  });
});

describe("firstToCheck while the characters are drawn again", () => {
  it("passes over a page whose redraw failed, which cannot be approved until the job ends", () => {
    const pages: GivenPage[] = [{ making: "failed" }, { making: "waiting" }, {}];
    expect(firstToCheck(shown({ whole: "characters", pages }))).toBe(3);
    expect(firstToCheck(shown({ whole: "characters", pages: pages.slice(0, 2) }))).toBeNull();
    expect(firstToCheck(shown({ pages }))).toBe(1);
  });

  it("passes over a page whose voice is being made", () => {
    expect(firstToCheck(shown({ pages: [{ open: "narration" }, {}] }))).toBe(2);
  });
});

describe("isPictureComing", () => {
  it.each<[string, BookShown, boolean]>([
    ["a page at rest", onePage({}), false],
    ["a new picture", onePage({ open: "page_picture" }), true],
    ["the missing pictures", onePage({ picture: "waiting", open: "book" }), true],
    ["new words", onePage({ open: "page_words" }), false],
    ["a narration", onePage({ open: "narration" }), false],
    ["the book being made, waiting", onePage({ making: "waiting" }, { whole: "book" }), true],
    ["the book being made, ready", onePage({}, { whole: "book" }), false],
    ["characters redrawn, failed", onePage({ making: "failed" }, { whole: "characters" }), false],
  ])("%s", (_, given, expected) => {
    expect(isPictureComing(given, 1)).toBe(expected);
  });

  it("is the same for the cover", () => {
    expect(isPictureComing(shown({ cover: { open: "cover" } }), "cover")).toBe(true);
    expect(isPictureComing(shown(), "cover")).toBe(false);
  });
});

describe("lastTryWords", () => {
  const tried = (part: object, making: object | null = null) =>
    ({ ...shown(), making, parts: { cover: part, pages: [part] } }) as unknown as BookShown;
  const failed = { open: null, lastTryFailed: "run_failed", newPictureFree: false };

  it("says the credit came back only where it did", () => {
    const back = "The new picture could not be made. Your picture credit came back.";
    expect(lastTryWords(tried(failed), 1)).toBe(back);
    expect(lastTryWords(tried(failed), "cover")).toBe(back);
    // A redraw for the characters was charged as a whole.
    expect(lastTryWords(tried({ ...failed, newPictureFree: true }), 1)).toBe("The new picture could not be made.");
    const stopped = { kind: "characters", status: "failed", failureCode: "run_failed", next: null, pages: [] };
    expect(lastTryWords(tried(failed, stopped), 1)).toBe("The new picture could not be made.");
  });

  it("says nothing when nothing failed, or while a picture is drawn", () => {
    expect(lastTryWords(tried({ ...failed, lastTryFailed: null }), 1)).toBeNull();
    expect(lastTryWords(tried({ ...failed, open: "page_picture" }), 1)).toBeNull();
  });
});

describe("why a page cannot be approved", () => {
  it.each<[string, BookShown, boolean, RegExp | null]>([
    ["it can", onePage({}), false, null],
    ["unsaved words", onePage({}), true, /Save what you typed/],
    ["no picture", onePage({ picture: "failed" }), false, /once it has a picture/],
    ["a voice", onePage({ open: "narration" }), false, /voice/],
    ["a new picture", onePage({ open: "page_picture" }), false, /when it is ready/],
    ["a redraw that failed", onePage({ making: "failed" }, { whole: "characters" }), false, /old picture/],
  ])("%s", (_, given, unsaved, words) => {
    const hint = approveHint(given, 1, unsaved);
    if (words) expect(hint).toMatch(words);
    else expect(hint).toBeNull();
  });
});

describe("why all cannot be approved", () => {
  it.each<[string, Given, boolean, RegExp | null]>([
    ["it can", {}, false, null],
    ["unsaved words", {}, true, /Save what you typed/],
    ["an open job", { pages: [{ open: "narration" }] }, false, /still being made/],
    ["a page with no picture", { pages: [{ picture: "failed" }] }, false, /need a picture/],
    ["a cover with no art", { cover: { art: "failed" } }, false, /need a picture/],
    ["no title on the cover", { cover: { titled: false } }, false, /title/],
  ])("%s", (_, given, unsaved, words) => {
    const hint = approveAllHint(shown(given), unsaved);
    if (words) expect(hint).toMatch(words);
    else expect(hint).toBeNull();
  });
});

describe("canChange", () => {
  it.each<[string, BookShown, boolean]>([
    ["a page at rest", onePage({}), true],
    ["a page with no picture", onePage({ picture: "failed" }), true],
    ["an open job for the page", onePage({ open: "page_words" }), false],
    ["an open narration", onePage({ open: "narration" }), false],
    ["the book being made", onePage({}, { whole: "book" }), false],
    ["the characters being redrawn", onePage({}, { whole: "characters" }), false],
  ])("%s", (_, given, expected) => {
    expect(canChange(given, 1)).toBe(expected);
  });
});

describe("canApprovePage", () => {
  it.each<[string, BookShown, boolean, boolean]>([
    ["a ready page", onePage({}), false, true],
    ["unsaved words", onePage({}), true, false],
    ["no ready picture", onePage({ picture: "failed" }), false, false],
    ["an open narration", onePage({ open: "narration" }), false, false],
    ["an open new picture", onePage({ open: "page_picture" }), false, false],
    ["an early check, the page ready", onePage({}, { whole: "book" }), false, true],
    ["an early check, the page waiting", onePage({ picture: "waiting", making: "waiting" }, { whole: "book" }), false, false],
    ["characters redrawn, the page drawn", onePage({}, { whole: "characters" }), false, true],
    ["characters redrawn, the old picture", onePage({ making: "waiting" }, { whole: "characters" }), false, false],
  ])("%s", (_, given, unsaved, expected) => {
    expect(canApprovePage(given, 1, unsaved)).toBe(expected);
  });
});

describe("canApproveCover", () => {
  it.each<[string, Given, boolean, boolean]>([
    ["a titled cover", {}, false, true],
    ["an unsaved title", {}, true, false],
    ["no titled picture", { cover: { titled: false } }, false, false],
    ["no ready art", { cover: { art: "failed" } }, false, false],
    ["a cover being drawn", { cover: { open: "cover" } }, false, false],
    ["characters redrawn, the cover to come", { whole: "characters", cover: { making: "waiting" } }, false, false],
    ["characters redrawn, the cover drawn", { whole: "characters" }, false, true],
  ])("%s", (_, given, unsaved, expected) => {
    expect(canApproveCover(shown(given), unsaved)).toBe(expected);
  });
});

describe("canApproveAll", () => {
  it.each<[string, Given, boolean, boolean]>([
    ["everything ready", {}, false, true],
    ["unsaved words", {}, true, false],
    ["no titled picture", { cover: { titled: false } }, false, false],
    ["no ready art", { cover: { art: "failed" } }, false, false],
    ["an open job on a page", { pages: [{}, { open: "narration" }] }, false, false],
    ["an open job on the cover", { cover: { open: "cover" } }, false, false],
    ["a picture not ready", { pages: [{}, { picture: "failed" }] }, false, false],
    ["the book being made", { whole: "book" }, false, false],
    ["no pages yet", { pages: [] }, false, false],
  ])("%s", (_, given, unsaved, expected) => {
    expect(canApproveAll(shown(given), unsaved)).toBe(expected);
  });
});

describe("needsTitle", () => {
  const untitled = { titled: false };

  it.each<[string, Given, boolean]>([
    ["a book ready to check", { cover: untitled }, true],
    ["an approved book", { state: "approved", cover: untitled }, true],
    ["a book being made", { whole: "book", cover: untitled }, false],
    ["a stopped book", { state: "failed", cover: untitled }, false],
    ["the characters being redrawn", { whole: "characters", cover: untitled }, false],
    ["a cover job open", { cover: { ...untitled, open: "cover" } }, false],
    ["no ready art", { cover: { ...untitled, art: "failed" } }, false],
    ["a titled picture", {}, false],
  ])("%s", (_, given, expected) => {
    expect(needsTitle(shown(given))).toBe(expected);
  });
});

describe("needsVoices", () => {
  const stale = [{ voiceId: "a", stale: true }];

  it.each<[string, Given, boolean]>([
    ["every page read", {}, false],
    ["a stale narration", { pages: [{}, { narrations: stale }] }, true],
    ["no narration", { pages: [{}, { narrations: [] }] }, true],
    ["one in another voice that fits", { pages: [{ narrations: [...stale, { voiceId: "b", stale: false }] }] }, false],
    ["a job open", { pages: [{ narrations: [] }, { open: "page_picture" }] }, false],
    ["a cover job open", { pages: [{ narrations: [] }], cover: { open: "cover" } }, false],
    ["the book being made", { whole: "book", pages: [{ narrations: [] }] }, false],
  ])("%s", (_, given, expected) => {
    expect(needsVoices(shown(given))).toBe(expected);
  });
});

describe("newPictureCost", () => {
  it("is the price of a page's picture or of the cover's", () => {
    expect(newPictureCost(shown(), 1)).toEqual({ free: false, cost: ONE });
    expect(newPictureCost(shown(), "cover")).toEqual({ free: false, cost: TWO });
  });

  it("is free where the job would not charge", () => {
    expect(newPictureCost(onePage({ free: true }), 1)).toEqual({ free: true, cost: null });
    expect(newPictureCost(shown({ cover: { free: true } }), "cover")).toEqual({ free: true, cost: null });
  });

  it("says neither when the price row is missing", () => {
    const given = { ...shown(), costs: { "cost:new_picture": null } } as unknown as BookShown;
    expect(newPictureCost(given, 1)).toEqual({ free: false, cost: null });
  });
});

it("has words for every refusal to start", () => {
  expect(START_WORDS).toEqual({
    busy: "Something is still being made for this page. Try again in a moment.",
    not_switched_on: "Making books is not switched on here yet.",
    not_enough_credits: "You do not have enough picture credits.",
    no_price: "Prices are not set up yet",
    price_changed: "The price of this has changed. Please look at the button again.",
    error: "Something went wrong. Try again.",
  });
});

describe("why the cover cannot be approved", () => {
  it.each<[string, BookShown, boolean, string | null]>([
    ["nothing is in the way", shownBook(), false, null],
    ["something is typed", shownBook(), true, "Save what you typed, or put it back, before you approve the cover."],
    [
      "a new picture is made",
      shownBook({ parts: { cover: { open: "cover", failure: null, lastTryFailed: null, newPictureFree: false } } }),
      false,
      "You can approve the cover when it is ready.",
    ],
    ["there is no art", shownBook({ cover: { art: null, artState: "failed" } }), false, "You can approve the cover once it has a picture."],
    ["there is no title on it", shownBook({ cover: { titled: null } }), false, "The title is not on the cover yet."],
    [
      "its redraw failed",
      shownBook({ making: { kind: "characters", cover: { state: "failed", picture: null } } }),
      false,
      "The cover still shows the old picture. You can approve it once the other pictures are done.",
    ],
  ])("when %s", (_, shown, unsaved, hint) => {
    expect(approveCoverHint(shown, unsaved)).toBe(hint);
  });
});

describe.each(["failed", "draft"] as const)("a book that reads as %s", (state) => {
  const read = shownBook({ book: { state } });

  it("takes no change and no approval", () => {
    expect(canChange(read, 1)).toBe(false);
    expect(canChangeCover(read)).toBe(false);
    expect(canApprovePage(read, 1, false)).toBe(false);
    expect(canApproveCover(read, false)).toBe(false);
    expect(canApproveAll(read, false)).toBe(false);
  });

  it("says why", () => {
    expect(approveHint(read, 1, false)).toBe("You can approve this page when the book is ready to check.");
    expect(approveCoverHint(read, false)).toBe("You can approve the cover when the book is ready to check.");
  });
});
