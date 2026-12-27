import { eq } from "drizzle-orm";
import { accounts } from "@swistory/shared/db/schema";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import type { Book } from "@swistory/story-engine/contract";
import { getBook, setCoverArtState } from "@swistory/story-engine/store";
import { newAccount, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { approveAllOf, approveCoverOf, approvePageOf } from "./approvals";
import {
  approveAll,
  approveCover,
  approvePage,
  drawCover,
  readPassage,
  saveBookQuestions,
  saveBookTitle,
  savePageTapLabel,
  savePageWords,
} from "./book-edit-actions";
import { passageOf, saveQuestions, saveTapLabel, saveTitle, saveWords } from "./book-edits";
import { drawTitle } from "./cover-title";

const getClaims = vi.fn();
const revalidatePath = vi.fn();
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/books" }) }));
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
vi.mock("./approvals", async (original) => {
  const real = await original<typeof import("./approvals")>();
  return {
    approvePageOf: vi.fn(real.approvePageOf),
    approveCoverOf: vi.fn(real.approveCoverOf),
    approveAllOf: vi.fn(real.approveAllOf),
  };
});
vi.mock("./cover-title", async (original) => {
  const real = await original<typeof import("./cover-title")>();
  return { ...real, drawTitle: vi.fn(real.drawTitle) };
});
vi.mock("./book-edits", async (original) => {
  const real = await original<typeof import("./book-edits")>();
  return {
    saveWords: vi.fn(real.saveWords),
    saveTapLabel: vi.fn(real.saveTapLabel),
    saveQuestions: vi.fn(real.saveQuestions),
    saveTitle: vi.fn(real.saveTitle),
    passageOf: vi.fn(real.passageOf),
  };
});

openTestDb();

async function signIn() {
  const id = await newAccount();
  const agreed = {
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: new Date(),
    privacyVersion: PRIVACY_VERSION,
    privacyAcceptedAt: new Date(),
  };
  await testDb().db.update(accounts).set(agreed).where(eq(accounts.id, id));
  getClaims.mockResolvedValue({ sub: id, email: "parent@example.com", amr: undefined });
  return id;
}

const read = async (bookId: string) => (await getBook(testDb().db, bookId))!;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("approving and drawing from a screen", () => {
  it("draws the title, approves a page, the cover, and all, and opens Read", async () => {
    const { id } = await wholeBook(await signIn());

    expect(await drawCover({ bookId: id })).toEqual({ status: "drawn" });
    const seen: Book = await read(id);
    const page = seen.pages[0]!;
    expect(await approvePage({ bookId: id, pageId: page.id, seen: page })).toEqual({ status: "approved" });
    expect(await approveCover({ bookId: id, seen })).toEqual({ status: "approved" });
    expect(await redirectFrom(() => approveAll({ bookId: id, seen }))).toBe(`/books/${id}/read`);

    expect((await read(id)).state).toBe("approved");
    expect(revalidatePath.mock.calls).toEqual([["/books"], ["/books"], ["/books"], ["/books"]]);
  });

  it("passes on only what was seen, and only the key of a file", async () => {
    const accountId = await signIn();
    const { id } = await wholeBook(accountId);
    await drawCover({ bookId: id });
    const seen = await read(id);
    const page = seen.pages[0]!;

    await approvePage({ bookId: id, pageId: page.id, seen: page });

    const { label, object, spot } = page.tapTarget;
    expect(approvePageOf).toHaveBeenCalledWith(accountId, id, page.id, {
      text: page.text,
      tapTarget: { label, object, spot },
      picture: { key: page.picture!.key },
    });
  });

  it("changes nothing and goes nowhere when the book changed", async () => {
    const { id } = await wholeBook(await signIn());
    await drawCover({ bookId: id });
    revalidatePath.mockClear();
    const seen = { ...(await read(id)), title: "Another title" };

    expect(await approveAll({ bookId: id, seen })).toEqual({ status: "changed" });
    expect((await read(id)).state).toBe("in_review");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("draws for a place", async () => {
    const { id } = await wholeBook(await signIn());

    const place = { titlePosition: "bottom", showReference: false } as const;
    expect(await drawCover({ bookId: id, place })).toEqual({ status: "drawn" });
    expect((await read(id)).cover).toMatchObject(place);
  });

  it("leaves My books alone when there is no art and no place was asked", async () => {
    const { id } = await wholeBook(await signIn());
    await setCoverArtState(testDb().db, id, "failed");

    expect(await drawCover({ bookId: id })).toEqual({ status: "no_art" });
    expect(revalidatePath).not.toHaveBeenCalled();
    const place = { titlePosition: "bottom", showReference: false } as const;
    expect(await drawCover({ bookId: id, place })).toEqual({ status: "no_art" });
    expect(revalidatePath.mock.calls).toEqual([["/books"]]);
  });

  it("answers gone for another account's book", async () => {
    const { id } = await wholeBook(await newAccount());
    await signIn();
    const seen = await read(id);

    expect(await drawCover({ bookId: id })).toEqual({ status: "gone" });
    expect(await approvePage({ bookId: id, pageId: seen.pages[0]!.id, seen: seen.pages[0]! })).toEqual({ status: "gone" });
    expect(await approveCover({ bookId: id, seen })).toEqual({ status: "gone" });
    expect(await approveAll({ bookId: id, seen })).toEqual({ status: "gone" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("answers an error for bad input, and asks for no work", async () => {
    const { id } = await wholeBook(await signIn());
    const seen = await read(id);
    const page = seen.pages[0]!;
    const error = { status: "error" };
    // What a browser could send in place of what the types promise.
    const bad = <T>(value: unknown) => value as T;

    expect(await approvePage({ bookId: "nothing", pageId: page.id, seen: page })).toEqual(error);
    expect(await approvePage({ bookId: id, pageId: "nothing", seen: page })).toEqual(error);
    expect(await approvePage({ bookId: id, pageId: page.id, seen: bad({ text: page.text }) })).toEqual(error);
    expect(await approveCover({ bookId: id, seen: bad({ title: 1, cover: seen.cover }) })).toEqual(error);
    expect(await approveAll({ bookId: id, seen: bad({ ...seen, pages: "all" }) })).toEqual(error);
    expect(await drawCover({ bookId: "nothing" })).toEqual(error);
    expect(await drawCover({ bookId: id, place: bad({ titlePosition: "middle", showReference: true }) })).toEqual(error);
    expect(await approvePage(bad(null))).toEqual(error);
    const longKey = { ...page, picture: { key: "k".repeat(1025) } };
    expect(await approvePage({ bookId: id, pageId: page.id, seen: longKey })).toEqual(error);
    expect(await approveAll({ bookId: id, seen: { ...seen, pages: Array(15).fill(page) } })).toEqual(error);

    for (const work of [approvePageOf, approveCoverOf, approveAllOf, drawTitle]) expect(work).not.toHaveBeenCalled();
  });
});

describe("changing a book from a screen", () => {
  it("saves words, a label, questions, and the title, and reads the passage", async () => {
    const accountId = await signIn();
    const { id, pages } = await wholeBook(accountId);
    const pageId = pages[0]!.id;
    const saved = { status: "saved" };

    expect(await savePageWords({ bookId: id, pageId, text: "New words." })).toEqual(saved);
    expect(await savePageTapLabel({ bookId: id, pageId, label: "the sheep" })).toEqual(saved);
    expect(await saveBookQuestions({ bookId: id, questions: ["Who?"] })).toEqual(saved);
    expect(await saveBookTitle({ bookId: id, title: "The Lost Lamb" })).toEqual(saved);
    expect(await readPassage({ bookId: id })).toMatchObject({ status: "found" });

    expect(saveWords).toHaveBeenCalledWith(accountId, id, pageId, "New words.");
    expect(saveTapLabel).toHaveBeenCalledWith(accountId, id, pageId, "the sheep");
    expect(saveQuestions).toHaveBeenCalledWith(accountId, id, ["Who?"]);
    expect(saveTitle).toHaveBeenCalledWith(accountId, id, "The Lost Lamb");
    expect(passageOf).toHaveBeenCalledWith(accountId, id);
    expect(revalidatePath.mock.calls).toEqual([["/books"], ["/books"], ["/books"], ["/books"]]);
  });

  it("leaves My books alone when nothing was saved", async () => {
    const { id, pages } = await wholeBook(await signIn());

    const answer = await savePageWords({ bookId: id, pageId: pages[0]!.id, text: "A monster." });

    expect(answer).toMatchObject({ status: "refused" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("answers an error for bad input, and asks for no work", async () => {
    const { id, pages } = await wholeBook(await signIn());
    const pageId = pages[0]!.id;
    const error = { status: "error" };
    const bad = <T>(value: unknown) => value as T;

    expect(await savePageWords({ bookId: "nothing", pageId, text: "Hello." })).toEqual(error);
    expect(await savePageWords({ bookId: id, pageId, text: "a".repeat(1501) })).toEqual(error);
    expect(await savePageTapLabel({ bookId: id, pageId: "nothing", label: "the sheep" })).toEqual(error);
    expect(await savePageTapLabel({ bookId: id, pageId, label: "a".repeat(81) })).toEqual(error);
    expect(await saveBookQuestions({ bookId: id, questions: bad("Who?") })).toEqual(error);
    expect(await saveBookQuestions({ bookId: id, questions: Array(6).fill("Who?") })).toEqual(error);
    expect(await saveBookTitle({ bookId: id, title: bad(1) })).toEqual(error);
    expect(await readPassage(bad(null))).toEqual(error);

    for (const work of [saveWords, saveTapLabel, saveQuestions, saveTitle, passageOf]) {
      expect(work).not.toHaveBeenCalled();
    }
  });
});
