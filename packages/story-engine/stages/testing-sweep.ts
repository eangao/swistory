import { jobs } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { RunDeps, RunLook } from "./deps";
import { sweepJobs } from "./sweep";
import type { World } from "./testing";

// For tests only: what a test of the sweeper needs on top of ./testing.

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

export const ago = (world: World, ms: number): Date => new Date(world.clock.now.getTime() - ms);

/** Sets a job's times. A time given here wins over the one the schema sets on every update. */
export async function age(
  world: World,
  jobId: string,
  { updated, created = updated }: { updated: number; created?: number },
): Promise<void> {
  await world.db
    .update(jobs)
    .set({ updatedAt: ago(world, updated), createdAt: ago(world, created) })
    .where(eq(jobs.id, jobId));
}

/** A run that has ended, long ago unless the test says when. */
export const ended = (how: "lost" | "failed", endedAt: Date | null = null): RunLook => ({ state: "ended", how, endedAt });

export const sweep = (world: World) => sweepJobs({ ...world.deps, runs: world.runs });

/** A worker that is gone when the seventh picture is asked for: the characters and the cover are done by then. */
export function goneMidway(deps: RunDeps): RunDeps {
  let pictures = 0;
  const adapter: RunDeps["adapter"] = (wanted) => {
    if (wanted === "picture" && ++pictures === 7) throw new TypeError("The worker is gone");
    return deps.adapter(wanted);
  };
  return { ...deps, adapter };
}
