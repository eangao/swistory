import type { Db } from "@swistory/shared/db";
import { accounts, books, jobs, providerCalls } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Capability, MethodInput, MethodName, MethodOutput } from "../contract";
import type { Adapter, AdapterMethod, CallContext, CallResult } from "./adapter";
import { asProviderError, ProviderError } from "./errors";
import { forTheRecord, hashInput, withoutAddresses } from "./redact";

export type RecordedCall<C extends Capability, M extends MethodName<C>> = {
  adapter: Adapter<C>;
  method: M;
  input: MethodInput<C, M>;
  context?: CallContext;
  /** What the call may cost, kept on the row until the real cost is known. */
  estimateUsd?: number;
  accountId?: string | null;
  /** With a job, the call opens only while that job is running. */
  jobId?: string | null;
  stageId?: string | null;
  bookId?: string | null;
};

type Row = typeof providerCalls.$inferInsert;
type Ending = Pick<Row, "status" | "response" | "errorCode" | "errorMessage">;
type Paid = Pick<Row, "costUsd" | "providerRequestId">;

/**
 * The one way an adapter method is run outside a test of the adapter itself. It opens a
 * `provider_calls` row, runs the method, and closes the row with the cost or with the error.
 * Whatever goes wrong with the provider is thrown as a ProviderError. No transaction is held while
 * the provider works, so call it outside one.
 */
export async function recordedCall<C extends Capability, M extends MethodName<C>>(
  db: Db,
  { adapter, method, input, context = {}, estimateUsd = 0, accountId, jobId, stageId, bookId }: RecordedCall<C, M>,
): Promise<CallResult<MethodOutput<C, M>>> {
  const callId = await db.transaction(async (tx) => {
    // Always the account, then the book, then the job: the order a delete takes them in. Any other
    // order and the two wait for each other, and Postgres stops one of them.
    if (accountId) await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for("key share");
    if (bookId) {
      const [book] = await tx.select({ id: books.id }).from(books).where(eq(books.id, bookId)).for("key share");
      if (!book) throw new ProviderError("job_ended", "The book is gone");
    }
    if (jobId) {
      // Locked, so a cancel that lands now waits for the row and the next call sees it.
      const [job] = await tx.select({ state: jobs.state }).from(jobs).where(eq(jobs.id, jobId)).for("update");
      if (job?.state !== "running") throw new ProviderError("job_ended", "The job is not running");
    }
    const [call] = await tx
      .insert(providerCalls)
      .values({
        accountId,
        jobId,
        stageId,
        bookId,
        capability: adapter.capability,
        provider: adapter.provider,
        model: adapter.model,
        inputHash: hashInput({ method, input }),
        estimateUsd,
        request: forTheRecord({ method, input }),
      })
      .returning({ id: providerCalls.id });
    return call!.id;
  });

  // The row may have changed while the provider worked. Deleting an account empties it: no words go
  // back in. The end of its job closes it: it stays as it is, and only what was paid is added.
  const close = (ending: Ending, paid: Paid = {}) =>
    db.transaction(async (tx) => {
      const thisCall = eq(providerCalls.id, callId);
      const [row] = await tx
        .select({ status: providerCalls.status, request: providerCalls.request })
        .from(providerCalls)
        .where(thisCall)
        .for("update");
      const isEmptied = row?.request === null;
      const closing = {
        ...ending,
        finishedAt: new Date(),
        ...(isEmptied && { response: null, errorMessage: null }),
      };
      const values = { ...paid, ...(row?.status === "running" && closing) };
      if (Object.keys(values).length > 0) await tx.update(providerCalls).set(values).where(thisCall);
    });

  let result: CallResult<MethodOutput<C, M>>;
  try {
    result = await (adapter[method] as AdapterMethod<C, M>)(input, context);
  } catch (thrown) {
    const error = asProviderError(thrown);
    await close({ status: "failed", errorCode: error.code, errorMessage: withoutAddresses(error.message) });
    throw error;
  }
  await close(
    { status: "done", response: forTheRecord(result.output) },
    { costUsd: result.costUsd, providerRequestId: result.providerRequestId },
  );
  return result;
}
