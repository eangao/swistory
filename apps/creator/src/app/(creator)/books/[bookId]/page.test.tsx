/** @vitest-environment jsdom */
import { randomUUID } from "node:crypto";
import { cleanup, render, screen, within } from "@testing-library/react";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { sampleBook } from "@swistory/story-engine/sample";
import { createBook } from "@swistory/story-engine/store";
import { addJob, newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import BookPage, { maxDuration, metadata } from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/book-actions", () => ({ readBook: vi.fn(), continueBook: vi.fn(), stopMaking: vi.fn(), deleteStoryBook: vi.fn() }));
vi.mock("@/server/book-edit-actions", () => ({ drawCover: vi.fn(async () => ({ status: "error" })) }));
vi.mock("@/server/go-to", async () => ({ goTo: (await import("@/testing/navigation")).redirect }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}), storageEnv: () => null }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();
let accountId: string;
beforeAll(async () => {
  await seedPlaceholderPrices(testDb().db);
});
beforeEach(async () => {
  accountId = await newAccount();
  requireAccount.mockReset().mockResolvedValue({ id: accountId, settings: {}, pictureCredits: 3, videoCredits: 0 });
});
afterEach(cleanup);

const open = (bookId: string, check?: string | string[]) =>
  BookPage({ params: Promise.resolve({ bookId }), searchParams: Promise.resolve({ check }) });
const isMaking = () => screen.queryByRole("heading", { level: 1, name: "Making your story book" }) !== null;

async function beingMade() {
  const book = await wholeBook(accountId);
  await setState(book.id, "making");
  const parts = [
    { kind: "story", number: null, state: "done", code: null },
    { kind: "check", number: null, state: "done", code: null },
  ] as const;
  await addJob(book, { kind: "book", state: "running", progress: { parts: [...parts] } });
  return book;
}

describe("the page of a book", () => {
  it("asks the gate and shows a book being made, at the second step", async () => {
    const book = await beingMade();
    render(await open(book.id));

    expect(requireAccount).toHaveBeenCalledOnce();
    expect(isMaking()).toBe(true);
    expect(screen.getByText(new RegExp(book.title))).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Steps" })).getAllByRole("listitem");
    expect(steps[1]).toHaveAttribute("aria-current", "step");
  });

  it("shows review early only for check=1", async () => {
    const { id } = await beingMade();
    render(await open(id, "1"));
    expect(isMaking()).toBe(false);
    cleanup();

    for (const check of ["0", ["1", "1"]]) {
      render(await open(id, check));
      expect(isMaking()).toBe(true);
      cleanup();
    }
  });

  it("shows review for a book that is made, and the making screen for one that failed", async () => {
    const { id } = await wholeBook(accountId);
    render(await open(id));
    expect(isMaking()).toBe(false);
    cleanup();

    await setState(id, "failed");
    render(await open(id));
    expect(isMaking()).toBe(true);
  });

  it("sends a draft to Create, and another account's book or a bad id to My books", async () => {
    const draft = await createBook(testDb().db, accountId, sampleBook);
    const other = await wholeBook(await newAccount());

    expect(await redirectFrom(() => open(draft.id))).toBe(`/create?book=${draft.id}`);
    expect(await redirectFrom(() => open(other.id))).toBe("/books");
    expect(await redirectFrom(() => open(randomUUID()))).toBe("/books");
    expect(await redirectFrom(() => open("not-an-id"))).toBe("/books");
  });

  it("shows nothing when the gate turns the visit away", async () => {
    requireAccount.mockRejectedValue(new Error("turned away"));
    await expect(open(randomUUID())).rejects.toThrow("turned away");
  });

  it("has a name, and time for its actions", () => {
    expect(metadata.title).toBe("Your book");
    expect(maxDuration).toBe(60);
  });
});
