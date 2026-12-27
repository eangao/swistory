import { eq } from "drizzle-orm";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { prices } from "@swistory/shared/db/schema";
import { openTestDb, testDb } from "@/testing/db";
import { readBookCosts, readCosts } from "./book-costs";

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

describe("readCosts", () => {
  it("reads an amount for every cost code", async () => {
    await change("cost:characters", { credits: 3 });
    const one = { credits: 1, kind: "picture" };

    expect(await readCosts()).toEqual({
      "cost:book:6": one,
      "cost:book:10": one,
      "cost:book:14": one,
      "cost:new_picture": one,
      "cost:new_cover": one,
      "cost:rewrite": one,
      "cost:characters": { credits: 3, kind: "picture" },
    });
  });

  it("is null for a row that is missing or not active", async () => {
    await testDb().db.delete(prices).where(eq(prices.code, "cost:rewrite"));
    await change("cost:new_cover", { isActive: false });

    expect(await readCosts()).toMatchObject({
      "cost:new_picture": { credits: 1 },
      "cost:new_cover": null,
      "cost:rewrite": null,
    });
  });
});
