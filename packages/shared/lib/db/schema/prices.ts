import { sql } from "drizzle-orm";
import { boolean, integer, pgTable, text } from "drizzle-orm/pg-core";
import { creditKind, priceKind, type CreditKind, type PriceKind } from "../values";
import { fixed, id, oneOf, rule, times } from "./columns";

/**
 * One number the business sets. The codes are in lib/db/prices.ts; the numbers are set in the
 * database by the engineer and never written in this repo.
 */
export const prices = pgTable(
  "prices",
  {
    id: id(),
    code: text().notNull().unique("prices_code_unique"),
    kind: fixed<PriceKind>().notNull(),
    creditKind: fixed<CreditKind>(),
    // How many credits. 0 is an action that is free.
    credits: integer(),
    // Money. Null on a row that has none.
    amountCentavos: integer(),
    name: text().notNull(),
    sortOrder: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    ...times(),
  },
  (t) => [
    oneOf("prices_kind_check", t.kind, priceKind),
    oneOf("prices_credit_kind_check", t.creditKind, creditKind),
    rule(
      "prices_numbers_check",
      sql`(${t.credits} is null or ${t.credits} >= 0) and (${t.amountCentavos} is null or ${t.amountCentavos} >= 0)`,
    ),
  ],
).enableRLS();
