import { sql } from "drizzle-orm";
import { index, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { creditKind, orderStatus, type CreditKind, type OrderStatus } from "../values";
import { accounts } from "./accounts";
import { fixed, id, oneOf, rule, time, times } from "./columns";

/** One checkout: credits now, the membership later (which has no credits). Kept when the account goes. */
export const orders = pgTable(
  "orders",
  {
    id: id(),
    accountId: uuid().references(() => accounts.id, { onDelete: "set null" }),
    // A copy of the price's code, not a key to it: what was sold does not change with the price list.
    priceCode: text().notNull(),
    status: fixed<OrderStatus>().notNull().default("pending"),
    creditKind: fixed<CreditKind>(),
    credits: integer(),
    amountCentavos: integer().notNull(),
    currency: text().notNull().default("PHP"),
    provider: text().notNull(),
    providerCheckoutId: text().unique("orders_provider_checkout_id_unique"),
    providerPaymentId: text(),
    paidAt: time(),
    ...times(),
  },
  (t) => [
    index("orders_account_id_index").on(t.accountId),
    oneOf("orders_status_check", t.status, orderStatus),
    oneOf("orders_credit_kind_check", t.creditKind, creditKind),
    rule("orders_credits_check", sql`(${t.creditKind} is null) = (${t.credits} is null) and (${t.credits} is null or ${t.credits} > 0)`),
    rule("orders_amount_centavos_check", sql`${t.amountCentavos} >= 0`),
  ],
).enableRLS();
