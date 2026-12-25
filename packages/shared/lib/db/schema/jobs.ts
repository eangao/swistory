import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import {
  jobKind,
  jobState,
  stageKind,
  stageStatus,
  type JobKind,
  type JobState,
  type StageKind,
  type StageStatus,
} from "../values";
import { accounts } from "./accounts";
import { books, pages } from "./books";
import { fixed, id, oneOf, rule, time, times } from "./columns";

/** One run that makes something. The book's row exists before its job. */
export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    // Only for a single page action. Writing the story again replaces the pages; the job stays.
    pageId: uuid().references(() => pages.id, { onDelete: "set null" }),
    kind: fixed<JobKind>().notNull(),
    state: fixed<JobState>().notNull().default("queued"),
    // The background run's id.
    runId: text(),
    // Its shape is item 6's.
    progress: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    failureCode: text(),
    failureMessage: text(),
    startedAt: time(),
    finishedAt: time(),
    ...times(),
  },
  (t) => [
    index("jobs_account_id_index").on(t.accountId),
    index("jobs_book_id_created_at_index").on(t.bookId, t.createdAt),
    index("jobs_page_id_index").on(t.pageId),
    index("jobs_run_id_index").on(t.runId),
    oneOf("jobs_kind_check", t.kind, jobKind),
    oneOf("jobs_state_check", t.state, jobState),
  ],
).enableRLS();

/** One step of a job. Another try is a new row. */
export const jobStages = pgTable(
  "job_stages",
  {
    id: id(),
    jobId: uuid()
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    kind: fixed<StageKind>().notNull(),
    attempt: integer().notNull().default(1),
    status: fixed<StageStatus>().notNull().default("pending"),
    input: jsonb().$type<Record<string, unknown>>(),
    output: jsonb().$type<Record<string, unknown>>(),
    inputHash: text(),
    failureCode: text(),
    failureMessage: text(),
    startedAt: time(),
    finishedAt: time(),
    ...times(),
  },
  (t) => [
    unique("job_stages_job_id_kind_attempt_unique").on(t.jobId, t.kind, t.attempt),
    rule("job_stages_attempt_check", sql`${t.attempt} >= 1`),
    oneOf("job_stages_kind_check", t.kind, stageKind),
    oneOf("job_stages_status_check", t.status, stageStatus),
  ],
).enableRLS();
