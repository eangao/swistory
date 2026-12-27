/** @vitest-environment jsdom */
import { randomUUID } from "node:crypto";
import { cleanup, render, screen, within } from "@testing-library/react";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { sampleBook } from "@swistory/story-engine/sample";
import { createBook } from "@swistory/story-engine/store";
import { newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import CoverPage, { maxDuration, metadata } from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));
vi.mock("@/testing/book-actions", async (original) => {
  const actions = await original<typeof import("@/testing/book-actions")>();
  // The titled picture of a new book is missing, so the screen asks for it.
  actions.drawCover.mockResolvedValue({ status: "error" });
  return actions;
});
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

const open = (bookId: string) => CoverPage({ params: Promise.resolve({ bookId }) });

describe("the page of a cover", () => {
  it("asks the gate and shows the cover of a book that is made, at the second step", async () => {
    const { id } = await wholeBook(accountId);
    render(await open(id));

    expect(requireAccount).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { level: 1, name: "Book cover" })).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Steps" })).getAllByRole("listitem");
    expect(steps[1]).toHaveAttribute("aria-current", "step");
  });

  it("sends a book in any other state to its own page", async () => {
    const { id } = await wholeBook(accountId);
    for (const state of ["making", "failed"] as const) {
      await setState(id, state);
      expect(await redirectFrom(() => open(id))).toBe(`/books/${id}`);
    }
  });

  it("sends a draft to Create, and a book that is not there to My books", async () => {
    const draft = await createBook(testDb().db, accountId, sampleBook);
    const other = await wholeBook(await newAccount());

    expect(await redirectFrom(() => open(draft.id))).toBe(`/create?book=${draft.id}`);
    expect(await redirectFrom(() => open(other.id))).toBe("/books");
    expect(await redirectFrom(() => open(randomUUID()))).toBe("/books");
  });

  it("has a name, and time for its actions", () => {
    expect(metadata.title).toBe("Book cover");
    expect(maxDuration).toBe(60);
  });
});
