import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@swistory/shared/db";
import { PRICE_CODES } from "@swistory/shared/db/prices";
import { prices } from "@swistory/shared/db/schema";
import type { CreditKind, PageCount } from "@swistory/shared/db/values";
import type { CostCode, Costs } from "@/lib/book-shown";

export type BookCost = { credits: number; kind: CreditKind };
export type BookCosts = Record<PageCount, BookCost | null>;

const COST_CODES = PRICE_CODES.filter((code): code is CostCode => code.startsWith("cost:"));

/** What each thing that spends credits costs, from the price rows. Null where no row says. */
export async function readCosts(): Promise<Costs> {
  const rows = await getDb()
    .select({ code: prices.code, credits: prices.credits, kind: prices.creditKind })
    .from(prices)
    .where(and(inArray(prices.code, COST_CODES), eq(prices.isActive, true)));
  const costOf = (wanted: CostCode): BookCost | null => {
    const { credits = null, kind = null } = rows.find(({ code }) => code === wanted) ?? {};
    return credits === null || kind === null ? null : { credits, kind };
  };
  return Object.fromEntries(COST_CODES.map((code) => [code, costOf(code)])) as Costs;
}

/** What a book of each length costs. */
export async function readBookCosts(): Promise<BookCosts> {
  const costs = await readCosts();
  return { 6: costs["cost:book:6"], 10: costs["cost:book:10"], 14: costs["cost:book:14"] };
}
