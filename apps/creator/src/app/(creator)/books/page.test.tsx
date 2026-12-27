/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { books } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import type { BookChoices } from "@swistory/story-engine/contract";
import type { Making } from "@swistory/story-engine/stages";
import { createBook, ensureAccount } from "@swistory/story-engine/store";
import { openTestDb, testDb } from "@/testing/db";
import BooksPage from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", async (original) => ({
  ...(await original<typeof import("@/server/gate")>()),
  requireAccount: () => requireAccount(),
}));
const getMaking = vi.fn<(asked: { accountId: string; bookId: string }) => Promise<Making | null>>();
vi.mock("@/server/making", () => ({ getMaking: (asked: { accountId: string; bookId: string }) => getMaking(asked) }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/create-actions", () => ({ deleteDraft: vi.fn() }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}), storageEnv: () => null }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();
beforeEach(() => {
  getMaking.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const choices: BookChoices = {
  kind: "bible",
  idea: "the lost sheep story, make it gentle",
  storyPlan: "A plan.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  translation: "web",
};

async function newOwner() {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  requireAccount.mockReset().mockResolvedValue({ id, pictureCredits: 3, videoCredits: 0 });
  return id;
}

async function newBook(ownerId: string, values: Partial<typeof books.$inferInsert> = {}, extra: Partial<BookChoices> = {}) {
  const book = await createBook(testDb().db, ownerId, { ...choices, ...extra });
  if (Object.keys(values).length) await testDb().db.update(books).set(values).where(eq(books.id, book.id));
  return book.id;
}

const show = async (filter?: string) => render(await BooksPage({ searchParams: Promise.resolve({ show: filter }) }));

const main = () => within(screen.getByRole("main"));
const titles = () => main().queryAllByRole("heading", { level: 2 }).map((each) => each.textContent);
const filters = () => within(main().getByRole("navigation", { name: "Filter books" }));

describe("My books with no books", () => {
  it("shows the two lines and both links, and no grid", async () => {
    await newOwner();
    await show();

    expect(main().getByRole("heading", { level: 1, name: "My books" })).toBeInTheDocument();
    expect(main().getByText("You have no books yet.")).toBeInTheDocument();
    expect(main().getByText("Your first story book starts with one idea.")).toBeInTheDocument();
    expect(main().getByRole("link", { name: "Make a new story" })).toHaveAttribute("href", "/create");
    expect(main().getByRole("link", { name: "See a sample book" })).toHaveAttribute("href", "/sample");
    expect(main().queryByRole("list")).not.toBeInTheDocument();
    expect(main().queryByRole("navigation")).not.toBeInTheDocument();
  });
});

describe("My books", () => {
  let mine: { bible: string; character: string };

  beforeAll(async () => {
    const owner = await newOwner();
    mine = {
      bible: await newBook(owner, { title: "Noah", state: "approved", approvedAt: new Date("2026-12-01"), updatedAt: new Date("2026-12-01") }),
      character: await newBook(
        owner,
        { title: "Maya Tells the Truth", state: "failed", updatedAt: new Date("2026-12-02") },
        { kind: "character", scriptureRef: null, value: "honesty" },
      ),
    };
    await newBook(await newOwner(), { title: "Somebody else's book" });
    requireAccount.mockResolvedValue({ id: owner, pictureCredits: 3, videoCredits: 0 });
  });

  it("asks the gate, and shows its owner's books only, the newest change first", async () => {
    requireAccount.mockClear();
    await show();

    expect(requireAccount).toHaveBeenCalledTimes(1);
    expect(titles()).toEqual(["Maya Tells the Truth", "Noah"]);
    expect(document.body.textContent).not.toContain("Somebody else's book");
  });

  it("ends the grid with a way to make another, and offers the same above it", async () => {
    await show();

    const tiles = within(main().getByRole("list")).getAllByRole("listitem");
    expect(tiles).toHaveLength(3);
    expect(within(tiles[2]!).getByRole("link", { name: "Make a new story" })).toHaveAttribute("href", "/create");
    const makes = main().getAllByRole("link", { name: "Make a new story" });
    expect(makes.map((each) => each.getAttribute("href"))).toEqual(["/create", "/create"]);
  });

  it.each([
    [undefined, "All books", ["Maya Tells the Truth", "Noah"]],
    ["bible", "Bible stories", ["Noah"]],
    ["character", "Character-building", ["Maya Tells the Truth"]],
    ["unfinished", "Not finished", ["Maya Tells the Truth"]],
    ["nonsense", "All books", ["Maya Tells the Truth", "Noah"]],
  ])("?show=%s marks %s and shows only its books", async (filter, chosen, expected) => {
    await show(filter);

    expect(titles()).toEqual(expected);
    const current = filters().getByRole("link", { current: "page" });
    expect(current).toHaveTextContent(chosen);
    expect(current).toHaveClass("bg-swi-accent", "border-swi-accent-border");
    expect(current).not.toHaveClass("border-transparent");
    expect(filters().getAllByRole("link").filter((each) => each.hasAttribute("aria-current"))).toHaveLength(1);
    expect(filters().getAllByRole("link").map((each) => each.getAttribute("href"))).toEqual([
      "/books",
      "/books?show=bible",
      "/books?show=character",
      "/books?show=unfinished",
    ]);
  });

  it("gives each card the cover's address from the file store", async () => {
    await testDb()
      .db.update(books)
      .set({ coverArtKey: "sample/cover.png", coverArtMimeType: "image/png", coverArtState: "ready" })
      .where(eq(books.id, mine.bible));
    await testDb()
      .db.update(books)
      .set({ coverArtKey: "books/a/cover.png", coverArtMimeType: "image/png", coverArtState: "ready" })
      .where(eq(books.id, mine.character));
    const { container } = await show();

    expect([...container.querySelectorAll("img")].map((each) => each.getAttribute("src"))).toEqual([
      // The memory store's stand-in address, which shows the key asked for.
      "memory:books/a/cover.png",
      "/sample-files/cover.png",
    ]);
  });
});

describe("My books with a draft", () => {
  it("shows its idea and a Delete, and gives the heading somewhere to put focus after one", async () => {
    await newBook(await newOwner());
    await show();

    expect(titles()).toEqual(["the lost sheep story, make it gentle"]);
    expect(main().getByRole("button", { name: "Delete: the lost sheep story, make it gentle" })).toBeInTheDocument();
    const heading = main().getByRole("heading", { level: 1 });
    expect(heading).toHaveAttribute("id", "my-books");
    expect(heading).toHaveAttribute("tabindex", "-1");
  });
});

describe("My books with a filter that hides every book", () => {
  it("says so and offers All books", async () => {
    await newBook(await newOwner(), { title: "Noah" });
    await show("character");

    expect(main().queryByRole("list")).not.toBeInTheDocument();
    const line = main().getByText("No books match this choice.", { exact: false });
    expect(within(line).getByRole("link", { name: "All books" })).toHaveAttribute("href", "/books");
  });
});

describe("My books with a book that was not finished", () => {
  let owner: string;
  let ids: { stopped: string; failed: string; review: string };
  const jobOf = (status: Making["status"]) => ({ status }) as Making;
  const card = (title: string) => within(main().getByRole("heading", { level: 2, name: title }).closest("li")!);

  beforeAll(async () => {
    owner = await newOwner();
    ids = {
      stopped: await newBook(owner, { title: "Jonah", state: "failed" }),
      failed: await newBook(
        owner,
        { title: "Maya", state: "failed" },
        { kind: "character", scriptureRef: null, value: "honesty" },
      ),
      review: await newBook(owner, { title: "Noah", state: "in_review" }),
    };
  });
  beforeEach(() => {
    requireAccount.mockReset().mockResolvedValue({ id: owner, pictureCredits: 3, videoCredits: 0 });
    getMaking.mockImplementation(async ({ bookId }) => jobOf(bookId === ids.stopped ? "stopped" : "failed"));
  });

  it("says which was stopped, and asks only about the books that are not finished", async () => {
    await show();

    expect(card("Jonah").getByText("Stopped")).toBeInTheDocument();
    expect(card("Jonah").getByRole("link", { name: "Carry on: Jonah" })).toHaveAttribute("href", `/books/${ids.stopped}`);
    expect(card("Maya").getByText("Could not be made")).toBeInTheDocument();
    expect(card("Maya").getByRole("link", { name: "Try again: Maya" })).toBeInTheDocument();
    expect(getMaking.mock.calls.map(([asked]) => asked.bookId).sort()).toEqual([ids.stopped, ids.failed].sort());
    for (const [asked] of getMaking.mock.calls) expect(asked.accountId).toBe(owner);
  });

  it("does not ask about a book the filter hides", async () => {
    await show("bible");

    expect(getMaking.mock.calls.map(([asked]) => asked.bookId)).toEqual([ids.stopped]);
  });

  it("still shows every book when one cannot be asked about, and logs one code", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    getMaking.mockImplementation(async ({ bookId }) => {
      if (bookId === ids.stopped) throw Object.assign(new Error("secret words"), { code: "57014" });
      return jobOf("stopped");
    });
    await show();

    expect(titles()).toHaveLength(3);
    expect(card("Jonah").getByText("Could not be made")).toBeInTheDocument();
    expect(card("Maya").getByText("Stopped")).toBeInTheDocument();
    expect(error.mock.calls).toEqual([["Reading a book's last job failed:", "57014"]]);
  });
});
