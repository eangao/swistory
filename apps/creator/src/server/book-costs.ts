import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@swistory/shared/db";
import type { PriceCode } from "@swistory/shared/db/prices";
import { prices } from "@swistory/shared/db/schema";
import { PAGE_COUNTS, type CreditKind, type PageCount } from "@swistory/shared/db/values";

export type BookCost = { credits: number; kind: CreditKind };
export type BookCosts = Record<PageCount, BookCost | null>;

const codeOf = (pageCount: PageCount): PriceCode => `cost:book:${pageCount}`;

/** What a book of each length costs, from the price rows. Null where no row says. */
export async function readBookCosts(): Promise<BookCosts> {
  const rows = await getDb()
    .select({ code: prices.code, credits: prices.credits, kind: prices.creditKind })
    .from(prices)
    .where(and(inArray(prices.code, PAGE_COUNTS.map(codeOf)), eq(prices.isActive, true)));
  const costOf = (pageCount: PageCount): BookCost | null => {
    const { credits = null, kind = null } = rows.find(({ code }) => code === codeOf(pageCount)) ?? {};
    return credits === null || kind === null ? null : { credits, kind };
  };
  return { 6: costOf(6), 10: costOf(10), 14: costOf(14) };
}
