import { task } from "@trigger.dev/sdk";

/** What the ping task answers: proof the worker is up, and when it ran. */
export function ping(now: Date = new Date()): { ok: true; at: string } {
  return { ok: true, at: now.toISOString() };
}

// The first task, so the worker has something to run before the making job (roadmap item 6).
export const pingTask = task({
  id: "ping",
  maxDuration: 30,
  retry: { maxAttempts: 1 },
  run: async () => ping(),
});
