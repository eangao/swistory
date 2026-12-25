import { sweepJobs } from "@swistory/story-engine/stages";
import { schedules } from "@trigger.dev/sdk";
import { onWorker } from "./worker";

/** Finds the jobs whose run is lost. A sweep that is late or fails is not tried again: the next one is near. */
export const sweepJobsTask = schedules.task({
  id: "sweep-jobs",
  cron: "*/5 * * * *",
  ttl: "5m",
  maxDuration: 240,
  retry: { maxAttempts: 1 },
  concurrency: { total: 1 },
  run: () => onWorker(sweepJobs),
});
