import { randomUUID } from "node:crypto";
import type { Book } from "@swistory/story-engine/contract";
import { approvePage, getBook, setCoverTitle, setPictureState } from "@swistory/story-engine/store";
import { newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { approveAllOf, approveCoverOf, approvePageOf } from "./approvals";

vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/story-engine/store", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/store")>();
  return { ...real, approvePage: vi.fn(real.approvePage) };
});

openTestDb();

let accountId: string;

beforeAll(async () => {
  accountId = await newAccount();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const read = async (bookId: string) => (await getBook(testDb().db, bookId))!;

/** The account's own book in review, with its cover's title drawn, which the sample has not. */
async function book(): Promise<Book> {
  const { id } = await wholeBook(accountId);
  const titled = { key: `books/${id}/cover-titled.png`, mimeType: "image/png", width: 1024, height: 768 };
  await setCoverTitle(testDb().db, id, { titled, titlePosition: "top", showReference: true });
  return read(id);
}

async function approvals(bookId: string) {
  const { state, cover, pages } = await read(bookId);
  return { state, cover: cover.approved, pages: pages.filter((page) => page.approved).length };
}

const NONE = { state: "in_review", cover: false, pages: 0 };

type Page = Book["pages"][number];
const withPage = (seen: Book, change: (page: Page) => Partial<Page>): Book => ({
  ...seen,
  pages: seen.pages.map((page, index) => (index === 0 ? { ...page, ...change(page) } : page)),
});
const otherFile = (file: Page["picture"]) => ({ ...file!, key: "another.png" });

const OTHER_PAGE: [string, (seen: Book) => Book][] = [
  ["other words", (seen) => withPage(seen, () => ({ text: "Other words." }))],
  ["another picture", (seen) => withPage(seen, ({ picture }) => ({ picture: otherFile(picture) }))],
  ["another tap label", (seen) => withPage(seen, ({ tapTarget }) => ({ tapTarget: { ...tapTarget, label: "the gate" } }))],
];

const OTHER_COVER: [string, (seen: Book) => Book][] = [
  ["another title", (seen) => ({ ...seen, title: "Another title" })],
  ["another place", (seen) => ({ ...seen, cover: { ...seen.cover, titlePosition: "bottom" } })],
  ["the reference off", (seen) => ({ ...seen, cover: { ...seen.cover, showReference: false } })],
  ["another art", (seen) => ({ ...seen, cover: { ...seen.cover, art: otherFile(seen.cover.art) } })],
  ["another titled picture", (seen) => ({ ...seen, cover: { ...seen.cover, titled: otherFile(seen.cover.titled) } })],
];

const noTitled = (seen: Book): Book => ({ ...seen, cover: { ...seen.cover, titled: null } });

describe("approving what was shown", () => {
  it("approves one page, then the cover, and the last approval approves the book", async () => {
    const seen = await book();

    expect(await approvePageOf(accountId, seen.id, seen.pages[0]!.id, seen.pages[0]!)).toEqual({ status: "approved" });
    expect(await approvals(seen.id)).toEqual({ state: "in_review", cover: false, pages: 1 });

    expect(await approveCoverOf(accountId, seen.id, seen)).toEqual({ status: "approved" });
    expect(await approvals(seen.id)).toEqual({ state: "in_review", cover: true, pages: 1 });

    for (const page of seen.pages.slice(1)) await approvePageOf(accountId, seen.id, page.id, page);
    expect(await approvals(seen.id)).toEqual({ state: "approved", cover: true, pages: 6 });
  });

  it("approves every page and the cover at once", async () => {
    const seen = await book();

    expect(await approveAllOf(accountId, seen.id, seen)).toEqual({ status: "approved" });
    expect(await approvals(seen.id)).toEqual({ state: "approved", cover: true, pages: 6 });
  });
});

describe("a book that is no longer what was shown", () => {
  it.each(OTHER_PAGE)("approves nothing of a page seen with %s", async (_, change) => {
    const now = await book();
    const seen = change(now);

    expect(await approvePageOf(accountId, now.id, now.pages[0]!.id, seen.pages[0]!)).toEqual({ status: "changed" });
    expect(await approveAllOf(accountId, now.id, seen)).toEqual({ status: "changed" });
    expect(await approvals(now.id)).toEqual(NONE);
  });

  it.each(OTHER_COVER)("approves nothing of a cover seen with %s", async (_, change) => {
    const now = await book();
    const seen = change(now);

    expect(await approveCoverOf(accountId, now.id, seen)).toEqual({ status: "changed" });
    expect(await approveAllOf(accountId, now.id, seen)).toEqual({ status: "changed" });
    expect(await approvals(now.id)).toEqual(NONE);
  });
});

describe("a part that cannot be approved", () => {
  it("never approves a cover seen without its titled picture, though the store has one", async () => {
    const now = await book();

    expect(await approveCoverOf(accountId, now.id, noTitled(now))).toEqual({ status: "not_ready" });
    expect(await approveAllOf(accountId, now.id, noTitled(now))).toEqual({ status: "not_ready" });
    expect(await approvals(now.id)).toEqual(NONE);
  });

  it("never approves a cover that has no titled picture anywhere", async () => {
    const now = await wholeBook(accountId);

    expect(await approveCoverOf(accountId, now.id, now)).toEqual({ status: "not_ready" });
    expect(await approveAllOf(accountId, now.id, now)).toEqual({ status: "not_ready" });
    expect(await approvals(now.id)).toEqual(NONE);
  });

  it("answers not_ready for a page whose new picture is being made", async () => {
    const now = await book();
    await setPictureState(testDb().db, now.pages[0]!.id, "making");

    expect(await approvePageOf(accountId, now.id, now.pages[0]!.id, now.pages[0]!)).toEqual({ status: "not_ready" });
    expect(await approvals(now.id)).toEqual(NONE);
  });

  it("answers not_ready for all of a book that is not ready to check", async () => {
    const now = await book();
    await setState(now.id, "making");

    expect(await approveAllOf(accountId, now.id, now)).toEqual({ status: "not_ready" });
    expect(await approvals(now.id)).toEqual({ ...NONE, state: "making" });
  });
});

describe("a book or a page that is not there", () => {
  it("does not touch another account's book", async () => {
    const now = await book();
    const other = await newAccount();

    expect(await approvePageOf(other, now.id, now.pages[0]!.id, now.pages[0]!)).toEqual({ status: "gone" });
    expect(await approveCoverOf(other, now.id, now)).toEqual({ status: "gone" });
    expect(await approveAllOf(other, now.id, now)).toEqual({ status: "gone" });
    expect(await approvals(now.id)).toEqual(NONE);
  });

  it("does not approve a page through a book it is not in", async () => {
    const [one, two] = [await book(), await book()];

    expect(await approvePageOf(accountId, one.id, two.pages[0]!.id, two.pages[0]!)).toEqual({ status: "gone" });
    expect(await approvePageOf(accountId, one.id, randomUUID(), one.pages[0]!)).toEqual({ status: "gone" });
    expect(await approvals(one.id)).toEqual(NONE);
    expect(await approvals(two.id)).toEqual(NONE);
  });

  it("answers an error and logs one code when the store throws", async () => {
    const now = await book();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(approvePage).mockRejectedValueOnce(Object.assign(new Error("the words"), { code: "08006" }));

    expect(await approvePageOf(accountId, now.id, now.pages[0]!.id, now.pages[0]!)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Approving failed:", "08006"]]);
  });
});
