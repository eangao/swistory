/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { accounts } from "@swistory/shared/db/schema";
import { addAuthUser } from "@swistory/shared/db/testing";
import { createMemoryStore } from "@swistory/shared/storage";
import type { Book } from "@swistory/story-engine/contract";
import { makeSampleBook } from "@swistory/story-engine/sample";
import { approveAll, ensureAccount } from "@swistory/story-engine/store";
import { eq } from "drizzle-orm";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import Loading from "./loading";
import ReadPage from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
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

afterEach(cleanup);
beforeEach(() => {
  requireAccount.mockReset().mockResolvedValue(owner);
});

const open = (bookId: string) => ReadPage({ params: Promise.resolve({ bookId }) });

describe("reading a book", () => {
  it("shows the owner their approved book, with a way back to My books", async () => {
    const { container } = render(await open(approved.id));

    expect(screen.getByRole("heading", { level: 1, name: approved.title })).toBeInTheDocument();
    for (const page of approved.pages) expect(screen.getByText(page.text)).toBeInTheDocument();
    for (const link of screen.getAllByRole("link")) expect(link).toHaveAttribute("href", "/books");
    expect(screen.getAllByRole("img")).toHaveLength(approved.pages.length + 1);
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    for (const page of approved.pages) expect(container.innerHTML).not.toContain(page.illustrationPrompt);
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
