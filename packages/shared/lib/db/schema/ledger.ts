import { sql } from "drizzle-orm";
import { index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { creditKind, ledgerKind, type CreditKind, type LedgerKind } from "../values";
import { accounts } from "./accounts";
import { books } from "./books";
import { fixed, id, oneOf, rule, times } from "./columns";
import { jobs } from "./jobs";
import { orders } from "./orders";

/**
 * One movement of credits. The app never changes or deletes a row; only the database does, when
 * it clears the name of an account that went. The rules for writing one are item 13's.
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: id(),
    accountId: uuid().references(() => accounts.id, { onDelete: "set null" }),
    creditKind: fixed<CreditKind>().notNull(),
    kind: fixed<LedgerKind>().notNull(),
    delta: integer().notNull(),
    balanceAfter: integer().notNull(),
    jobId: uuid().references(() => jobs.id, { onDelete: "set null" }),
    orderId: uuid().references(() => orders.id, { onDelete: "set null" }),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    note: text(),
    ...times(),
  },
  (t) => [
    index("ledger_entries_account_id_created_at_index").on(t.accountId, t.createdAt),
    index("ledger_entries_book_id_index").on(t.bookId),
    uniqueIndex("ledger_entries_one_debit_per_job").on(t.jobId).where(sql`${t.kind} = 'debit'`),
    uniqueIndex("ledger_entries_one_refund_per_job").on(t.jobId).where(sql`${t.kind} = 'refund'`),
    uniqueIndex("ledger_entries_one_purchase_per_order").on(t.orderId).where(sql`${t.kind} = 'purchase'`),
    oneOf("ledger_entries_credit_kind_check", t.creditKind, creditKind),
    oneOf("ledger_entries_kind_check", t.kind, ledgerKind),
    rule(
      "ledger_entries_delta_check",
      sql`case ${t.kind} when 'debit' then ${t.delta} < 0 when 'adjustment' then ${t.delta} <> 0 else ${t.delta} > 0 end`,
    ),
    rule("ledger_entries_balance_after_check", sql`${t.balanceAfter} >= 0`),
  ],
).enableRLS();
