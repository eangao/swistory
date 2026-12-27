import { eq } from "drizzle-orm";
import { accounts } from "@swistory/shared/db/schema";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import type { Book } from "@swistory/story-engine/contract";
import { getBook } from "@swistory/story-engine/store";
import { newAccount, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { approveAllOf, approveCoverOf, approvePageOf } from "./approvals";
import { approveAll, approveCover, approvePage, drawCover } from "./book-edit-actions";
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
  return { drawTitle: vi.fn(real.drawTitle) };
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

    for (const work of [approvePageOf, approveCoverOf, approveAllOf, drawTitle]) expect(work).not.toHaveBeenCalled();
  });
});
