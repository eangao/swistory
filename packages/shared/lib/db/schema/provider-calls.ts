import { sql } from "drizzle-orm";
import { index, jsonb, numeric, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { capability, providerCallStatus, type Capability, type ProviderCallStatus } from "../values";
import { accounts } from "./accounts";
import { books } from "./books";
import { fixed, id, oneOf, rule, time, times } from "./columns";
import { jobs, jobStages } from "./jobs";

const usd = () => numeric({ precision: 12, scale: 6, mode: "number" });

/**
 * One call to a provider, real or mock, with its cost. Written by `recordedCall`
 * (@swistory/story-engine/providers). The row outlives what it points at, so the cost history stays.
 */
export const providerCalls = pgTable(
  "provider_calls",
  {
    id: id(),
    accountId: uuid().references(() => accounts.id, { onDelete: "set null" }),
    jobId: uuid().references(() => jobs.id, { onDelete: "set null" }),
    stageId: uuid().references(() => jobStages.id, { onDelete: "set null" }),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    capability: fixed<Capability>().notNull(),
    provider: text().notNull(),
    model: text().notNull(),
    providerRequestId: text(),
    inputHash: text().notNull(),
    status: fixed<ProviderCallStatus>().notNull().default("running"),
    estimateUsd: usd().notNull().default(0),
    costUsd: usd(),
    // No file bytes and no addresses.
    request: jsonb().$type<unknown>(),
    response: jsonb().$type<unknown>(),
    errorCode: text(),
    errorMessage: text(),
    startedAt: time().notNull().defaultNow(),
    finishedAt: time(),
    ...times(),
  },
  (t) => [
    index("provider_calls_account_id_index").on(t.accountId),
    index("provider_calls_job_id_index").on(t.jobId),
    index("provider_calls_stage_id_index").on(t.stageId),
    index("provider_calls_book_id_index").on(t.bookId),
    index("provider_calls_started_at_index").on(t.startedAt),
    oneOf("provider_calls_capability_check", t.capability, capability),
    oneOf("provider_calls_status_check", t.status, providerCallStatus),
    rule("provider_calls_cost_check", sql`${t.estimateUsd} >= 0 and (${t.costUsd} is null or ${t.costUsd} >= 0)`),
  ],
).enableRLS();
