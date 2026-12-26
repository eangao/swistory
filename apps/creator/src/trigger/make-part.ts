import { failRun, runJob } from "@swistory/story-engine/stages";
import { task } from "@trigger.dev/sdk";
import { runOf, type RunPayload } from "./runs";
import { onWorker, untilSettled } from "./worker";

/** One picture, one page's words, or the voices. Its own queue, so it never waits behind whole books. */
export const makePartTask = task({
  id: "make-part",
  concurrency: { total: 4 },
  maxDuration: 900,
  run: (payload: RunPayload, { ctx, signal }) => onWorker(async (deps) => runJob(deps, runOf(payload, ctx), signal)),
  onFailure: ({ payload, ctx }) => onWorker(async (deps) => failRun(deps, runOf(payload, ctx))),
  onCancel: untilSettled,
});
