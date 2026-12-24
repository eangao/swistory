import { eq } from "drizzle-orm";
import { PRICE_CODES, seedPlaceholderPrices } from "./prices";
import { prices } from "./schema";
import { createTestDb, type TestDb } from "./testing";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
});

afterAll(async () => {
  await test.close();
});

describe("the prices", () => {
  it("the codes are the contract's", () => {
    expect(PRICE_CODES).toEqual([
      "cost:book:6",
      "cost:book:10",
      "cost:book:14",
      "cost:new_picture",
      "cost:new_cover",
      "cost:rewrite",
      "cost:characters",
      "pack:picture:small",
      "pack:picture:medium",
      "pack:picture:large",
      "allowance:free_book",
      "cap:free_monthly",
    ]);
  });

  it("the seed writes one row per code, with 1 in each number the row uses", async () => {
    await seedPlaceholderPrices(test.db);
    const rows = await test.db.select().from(prices).orderBy(prices.sortOrder);
    expect(rows.map((row) => row.code)).toEqual([...PRICE_CODES]);

    for (const row of rows) {
      const kind = row.code.split(":")[0];
      expect(row.kind, row.code).toBe(kind);
      expect(row.creditKind, row.code).toBe(kind === "cap" ? null : "picture");
      expect(row.credits, row.code).toBe(kind === "cap" ? null : 1);
      expect(row.amountCentavos, row.code).toBe(kind === "cap" || kind === "pack" ? 1 : null);
      expect(row.name.length, row.code).toBeGreaterThan(0);
      expect(row.isActive).toBe(true);
    }
  });

  it("a second seed leaves the engineer's numbers alone and fills in what is missing", async () => {
    await test.db.update(prices).set({ credits: 25, name: "Mine" }).where(eq(prices.code, "cost:book:10"));
    await test.db.delete(prices).where(eq(prices.code, "cost:rewrite"));
    await seedPlaceholderPrices(test.db);

    expect(await test.db.$count(prices)).toBe(PRICE_CODES.length);
    const [kept] = await test.db.select().from(prices).where(eq(prices.code, "cost:book:10"));
    expect(kept).toMatchObject({ credits: 25, name: "Mine" });
  });
});
