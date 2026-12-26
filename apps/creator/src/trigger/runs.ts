import type { Run, RunLook, Runs } from "@swistory/story-engine/stages";
import { idempotencyKeys, NotFoundError, runs, tasks } from "@trigger.dev/sdk";
import { z } from "zod";

// The background runs, for the app that starts them and for the sweeper on the worker. A task is
// named by its string, so the app does not bundle what the tasks import.

/** What a run of `make-book` or `make-part` is given. */
const runPayload = z.object({ jobId: z.uuid(), resumes: z.int().min(0) });
export type RunPayload = z.infer<typeof runPayload>;

/** The run as the stages know it. Throws on a payload that is not one. */
export const runOf = (payload: unknown, ctx: { run: { id: string } }): Run => ({
  ...runPayload.parse(payload),
  runId: ctx.run.id,
});

type Status = Awaited<ReturnType<typeof runs.retrieve>>["status"];

/** A run in any other state is alive. `COMPLETED` is lost: the sweeper asks only about a job that is still open. */
const ENDED: Partial<Record<Status, "lost" | "failed">> = {
  FAILED: "failed",
  TIMED_OUT: "failed",
  CRASHED: "lost",
  SYSTEM_FAILURE: "lost",
  EXPIRED: "lost",
  CANCELED: "lost",
  COMPLETED: "lost",
};

export const triggerRuns: Runs = {
  async start({ task, jobId, resumes }) {
    const payload: RunPayload = { jobId, resumes };
    // Global, as a plain key belongs to the run it is made in, and the sweeper starts runs from one.
    // A key is kept for 30 days; the sweeper gives a job up after one.
    const idempotencyKey = await idempotencyKeys.create(["making", jobId, String(resumes)], { scope: "global" });
    const { id } = await tasks.trigger(task, payload, { idempotencyKey });
    return id;
  },

  async cancel(runId) {
    await runs.cancel(runId);
  },

  async look(runId): Promise<RunLook> {
    try {
      const { status, finishedAt, expiredAt, updatedAt } = await runs.retrieve(runId);
      const how = ENDED[status];
      return how ? { state: "ended", how, endedAt: finishedAt ?? expiredAt ?? updatedAt } : { state: "alive" };
    } catch (error) {
      if (error instanceof NotFoundError) return { state: "ended", how: "lost", endedAt: null };
      throw error;
    }
  },
};

/** Whether an event of the stages' log says that something went wrong: they are named so. */
export const isTrouble = (event: string): boolean => /_(failed|error)$/.test(event);
