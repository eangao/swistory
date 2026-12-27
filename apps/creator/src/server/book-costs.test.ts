import { eq } from "drizzle-orm";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { prices } from "@swistory/shared/db/schema";
import { openTestDb, testDb } from "@/testing/db";
import { readBookCosts } from "./book-costs";

vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();

const change = (code: string, set: Partial<typeof prices.$inferInsert>) =>
  testDb().db.update(prices).set(set).where(eq(prices.code, code));

beforeEach(async () => {
  await testDb().db.delete(prices);
  await seedPlaceholderPrices(testDb().db);
});

describe("readBookCosts", () => {
  it("reads each length's own row", async () => {
    await change("cost:book:6", { credits: 2 });
    await change("cost:book:10", { credits: 3 });
    await change("cost:book:14", { credits: 0 });

    expect(await readBookCosts()).toEqual({
      6: { credits: 2, kind: "picture" },
      10: { credits: 3, kind: "picture" },
      14: { credits: 0, kind: "picture" },
    });
  });

  it.each<[string, () => Promise<unknown>]>([
    ["missing", () => testDb().db.delete(prices).where(eq(prices.code, "cost:book:10"))],
    ["not active", () => change("cost:book:10", { isActive: false })],
    ["without credits", () => change("cost:book:10", { credits: null })],
  ])("is null for a row that is %s", async (_, spoil) => {
    await spoil();

    expect(await readBookCosts()).toMatchObject({ 6: { credits: 1 }, 10: null, 14: { credits: 1 } });
  });
});
