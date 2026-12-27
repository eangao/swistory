import { eq } from "drizzle-orm";
import { accounts } from "@swistory/shared/db/schema";
import { PRIVACY_VERSION, TERMS_VERSION } from "@swistory/shared/legal";
import { newAccount, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import { readBook } from "./book-actions";
import { readShown } from "./book-shown";

const getClaims = vi.fn();
vi.mock("@swistory/shared/auth/claims", () => ({ getClaims: () => getClaims() }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("next/navigation", () => import("@/testing/navigation"));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-swistory-path": "/books" }) }));
vi.mock("./book-shown", async (original) => {
  const real = await original<typeof import("./book-shown")>();
  return { ...real, readShown: vi.fn(real.readShown) };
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readBook", () => {
  it("shows a book of the account's own", async () => {
    const { id } = await wholeBook(await signIn());

    expect(await readBook({ bookId: id })).toMatchObject({ status: "shown", shown: { book: { id } } });
  });

  it("goes to My books for another account's book", async () => {
    const { id } = await wholeBook(await newAccount());
    await signIn();

    expect(await redirectFrom(() => readBook({ bookId: id }))).toBe("/books");
  });

  it("answers an error for input that names no book", async () => {
    await signIn();

    expect(await readBook({ bookId: "nothing" })).toEqual({ status: "error" });
  });

  it("answers an error and logs one code when the read throws", async () => {
    await signIn();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(readShown).mockRejectedValueOnce(Object.assign(new Error("the words of the book"), { code: "08006" }));

    expect(await readBook({ bookId: crypto.randomUUID() })).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Reading a book failed:", "08006"]]);
  });
});
