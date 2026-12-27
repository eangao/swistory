/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { accounts, books } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { createMemoryStore } from "@swistory/shared/storage";
import { lookUpClosingVerse } from "@swistory/story-engine/bible";
import type { Book } from "@swistory/story-engine/contract";
import { makeSampleBook } from "@swistory/story-engine/sample";
import { approveAll, ensureAccount } from "@swistory/story-engine/store";
import userEvent from "@testing-library/user-event";
import { eq } from "drizzle-orm";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { quietSound } from "@/testing/quiet-sound";
import Loading from "./loading";
import ReadPage from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
const urlFor = vi.fn<(key: string, options: { expiresInSeconds: number }) => Promise<string>>(async (key) => `/files/${key}`);
vi.mock("@/server/book-files", async (original) => ({
  ...(await original<typeof import("@/server/book-files")>()),
  bookFiles: () => ({ urlFor }),
}));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));

openTestDb();

async function newAccount() {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  const [account] = await testDb().db.select().from(accounts).where(eq(accounts.id, id));
  return account!;
}

let owner: Awaited<ReturnType<typeof newAccount>>;
let approved: Book;
let inReview: Book;

beforeAll(async () => {
  owner = await newAccount();
  const make = () => makeSampleBook(testDb().db, createMemoryStore(), owner.id);
  approved = await make();
  await approveAll(testDb().db, approved.id, approved);
  inReview = await make();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
beforeEach(() => {
  quietSound();
  requireAccount.mockReset().mockResolvedValue(owner);
});

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const open = (bookId: string) => ReadPage({ params: Promise.resolve({ bookId }) });

describe("reading a book", () => {
  it("opens the owner's approved book at its cover, with a way back to its share screen", async () => {
    render(await open(approved.id));

    expect(screen.getByRole("heading", { level: 1, name: approved.title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", `/books/${approved.id}/share`);
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
  });

  const withVerse = (closingVerseRef: string | null) =>
    testDb().db.update(books).set({ closingVerseRef }).where(eq(books.id, approved.id));

  it("gives Read mode the words of the closing verse, from the lookup", async () => {
    await withVerse("Psalm 23:1");
    const found = await lookUpClosingVerse("Psalm 23:1", approved.translation);
    if (!found.found) throw new Error("The verse was not found");

    expect((await open(approved.id)).props.closingVerseText).toBe(found.text);
  });

  it.each([null, "Psalm 999:1"])("gives no words for the closing verse %s", async (reference) => {
    await withVerse(reference);

    expect((await open(approved.id)).props).not.toHaveProperty("closingVerseText");
  });

  it("offers more books at the end", async () => {
    render(await open(approved.id));
    await press("I will read it myself");
    for (const page of approved.pages) {
      expect(document.querySelector("[data-scrolls] p")).toHaveTextContent(page.text);
      await press("Next");
    }

    expect(screen.getByRole("link", { name: "More books" })).toHaveAttribute("href", "/books");
  });

  it("reads with the owner's settings", async () => {
    const settings = { movement: false, tapSounds: false, autoPageTurn: true };
    requireAccount.mockResolvedValue({ ...owner, settings });

    expect((await open(approved.id)).props.settings).toEqual(settings);
  });

  it("hands the browser the trimmed book only", async () => {
    const { book } = (await open(approved.id)).props;

    expect(book).not.toHaveProperty("ownerId");
    expect(book).not.toHaveProperty("idea");
    expect(JSON.stringify(book)).not.toContain(owner.id);
  });

  it("signs the files for 12 hours, so a tablet left open over a nap still reads", async () => {
    urlFor.mockClear();
    await open(approved.id);

    expect(urlFor).toHaveBeenCalled();
    for (const [, options] of urlFor.mock.calls) expect(options).toEqual({ expiresInSeconds: 12 * 60 * 60 });
  });

  it("refuses another grown-up's book", async () => {
    requireAccount.mockResolvedValue(await newAccount());

    expect(await redirectFrom(() => open(approved.id))).toBe("/books");
  });

  it("refuses a book that is not approved", async () => {
    expect(await redirectFrom(() => open(inReview.id))).toBe("/books");
  });

  it.each(["00000000-0000-4000-8000-000000000000", "not-an-id"])("refuses the id %s", async (id) => {
    expect(await redirectFrom(() => open(id))).toBe("/books");
  });

  it("asks the gate before it reads anything", async () => {
    requireAccount.mockRejectedValue(new Error("turned away"));

    await expect(open(approved.id)).rejects.toThrow("turned away");
  });

  it("says it is loading while the database answers", () => {
    render(<Loading />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
});
