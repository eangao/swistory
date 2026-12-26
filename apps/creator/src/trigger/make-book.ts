import { failRun, runJob } from "@swistory/story-engine/stages";
import { task } from "@trigger.dev/sdk";
import { runOf, type RunPayload } from "./runs";
import { onWorker, untilSettled } from "./worker";

/** Whole books and changed characters: minutes of work. The tries are the config's. */
export const makeBookTask = task({
  id: "make-book",
  concurrency: { total: 5 },
  maxDuration: 3600,
  run: (payload: RunPayload, { ctx, signal }) => onWorker(async (deps) => runJob(deps, runOf(payload, ctx), signal)),
  onFailure: ({ payload, ctx }) => onWorker(async (deps) => failRun(deps, runOf(payload, ctx))),
  onCancel: untilSettled,
});
