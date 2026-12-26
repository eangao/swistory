import { getBook } from "../store";
import type { StartDeps } from "./deps";
import { endJob } from "./end";
import { bookJobs, isOpen, taskOf } from "./job";
import { stopRun } from "./launch";
import type { Asked } from "./start";

/**
 * Cancels the book's open `book` or `characters` job; the single parts have no cancel. The database
 * goes first, so nothing more is saved even when the run cannot be reached. A run that is still
 * being started has no id here: launchJob stops it.
 */
export async function cancelMaking(
  deps: StartDeps,
  { accountId, bookId }: Asked,
): Promise<{ ok: true; creditsBack: boolean } | { ok: false; reason: "not_found" | "nothing_open" }> {
  const { db, runs, log } = deps;
  if (!(await getBook(db, bookId, { ownerId: accountId }))) return { ok: false, reason: "not_found" };

  const job = (await bookJobs(db, bookId)).find((each) => isOpen(each.state) && taskOf(each.kind) === "make-book");
  if (!job) return { ok: false, reason: "nothing_open" };
  const ending = await endJob(deps, job.id, { state: "cancelled" });
  // It ended by itself a moment ago.
  if (!ending.ended) return { ok: false, reason: "nothing_open" };

  if (runs && ending.runId) await stopRun({ runs, log }, job.id, ending.runId);
  return { ok: true, creditsBack: ending.refunded };
}
