import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { pages } from "@swistory/shared/db/schema";
import type { ApprovedBook } from "@swistory/story-engine/contract";
import { makeBookPdf, makeCoverPicture, makePagePicture, type Download } from "@swistory/story-engine/export";
import { bookFiles } from "@/server/book-files";
import { newAccount, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirect, redirectFrom } from "@/testing/navigation";
import { GET, maxDuration } from "./route";

const requireAccount = vi.fn();
vi.mock("@/server/gate", async (original) => ({
  ...(await original<typeof import("@/server/gate")>()),
  requireAccount: () => requireAccount(),
}));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}), storageEnv: () => null }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();
let accountId: string;
let book: ApprovedBook;
beforeEach(async () => {
  // A PDF carries the time it was made, so two are only alike at one time.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T08:00:00Z") });
  accountId = await newAccount();
  requireAccount.mockReset().mockResolvedValue({ id: accountId });
  book = (await wholeBook(accountId, "approved")) as ApprovedBook;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ask = (bookId: string, query: string) =>
  GET(new Request(`http://localhost/books/${bookId}/download?${query}`), { params: Promise.resolve({ bookId }) });
const messageOf = async (response: Response) => ((await response.json()) as { message: string }).message;

describe("a download for the owner of an approved book", () => {
  const cases: [string, () => Promise<Download>][] = [
    ["part=book", () => makeBookPdf(book, bookFiles())],
    ["part=cover", () => makeCoverPicture(book, bookFiles(), { withTitle: true })],
    ["part=cover-art", () => makeCoverPicture(book, bookFiles(), { withTitle: false })],
    ["part=page&page=2", () => makePagePicture(book, bookFiles(), 2)],
  ];

  it.each(cases)("%s is the story engine's file, under its name, and not to be kept", async (query, make) => {
    const expected = await make();

    const response = await ask(book.id, query);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(expected.mimeType);
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="${expected.fileName}"; filename*=UTF-8''${encodeURIComponent(expected.fileName)}`,
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(expected.bytes))).toBe(true);
    expect(requireAccount).toHaveBeenCalledOnce();
  });

  it("sends a big file in more than one piece", async () => {
    const sizes: number[] = [];
    for await (const piece of (await ask(book.id, "part=book")).body!) sizes.push(piece.length);

    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(65_536);
  });

  it("has time to fetch every picture", () => {
    expect(maxDuration).toBeGreaterThanOrEqual(60);
  });
});

describe("a download that is not given", () => {
  const refused = async (bookId: string, query: string, status: number, message: string) => {
    const response = await ask(bookId, query);
    expect(response.status).toBe(status);
    expect(response.headers.get("content-disposition")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await messageOf(response)).toBe(message);
  };

  it("sends somebody with no session to sign in", async () => {
    requireAccount.mockImplementation(() => redirect("/sign-in"));

    expect(await redirectFrom(() => ask(book.id, "part=book"))).toBe("/sign-in");
  });

  it("is refused for a book in review", async () => {
    const inReview = await wholeBook(accountId);
    for (const query of ["part=book", "part=cover", "part=cover-art", "part=page&page=1"]) {
      await refused(inReview.id, query, 403, "This book is not approved");
    }
  });

  it("is not given when the book's row says approved and a page's does not", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await testDb().db.update(pages).set({ approvedAt: null }).where(eq(pages.bookId, book.id));

    for (const query of ["part=book", "part=page&page=1"]) {
      await refused(book.id, query, 500, "The download could not be made. Try again.");
    }
  });

  it("holds what was approved when the book is changed after it was read", async () => {
    const expected = await makePagePicture(book, bookFiles(), 1);
    const { query } = testDb().db;
    const find = query.books.findFirst.bind(query.books);
    vi.spyOn(query.books, "findFirst").mockImplementation((async (config: Parameters<typeof find>[0]) => {
      const row = await find(config);
      // A new picture, not approved by anybody, lands between the read and the file.
      await testDb()
        .db.update(pages)
        .set({ approvedAt: null, pictureKey: `books/${book.id}/never-seen.png` })
        .where(eq(pages.bookId, book.id));
      return row;
    }) as unknown as typeof find);

    const response = await ask(book.id, "part=page&page=1");

    expect(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(expected.bytes))).toBe(true);
  });

  it("is not there for another account, an unknown book or page, or an id that is none", async () => {
    await refused(book.id, "part=page&page=9", 404, "There is no page 9");
    for (const bookId of [randomUUID(), "not-an-id"]) {
      await refused(bookId, "part=book", 404, "We could not find that book.");
    }
    requireAccount.mockResolvedValue({ id: await newAccount() });
    await refused(book.id, "part=book", 404, "We could not find that book.");
  });

  it.each(["", "part=zip", "part=page", "part=page&page=0", "part=page&page=two", "part=page&page=1.5", "part=page&page=100"])(
    "answers the question %j with 400",
    async (query) => {
      await refused(book.id, query, 400, "We could not tell what to download.");
    },
  );

  it("names the part whose picture is missing, and no file key", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { key } = book.pages[1]!.picture;
    await bookFiles().remove(key);

    for (const query of ["part=book", "part=page&page=2"]) {
      await refused(book.id, query, 502, "The picture for page 2 could not be fetched. Try again.");
    }
    expect(log.mock.calls).toEqual([
      ["A download failed:", "missing_file"],
      ["A download failed:", "missing_file"],
    ]);
  });

  it("says no more than that it failed for anything else, and logs a code alone", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(testDb().db.query.books, "findFirst").mockRejectedValue(
      Object.assign(new Error("secret words"), { code: "57014" }),
    );

    await refused(book.id, "part=book", 500, "The download could not be made. Try again.");
    expect(log.mock.calls).toEqual([["A download failed:", "57014"]]);
  });
});
