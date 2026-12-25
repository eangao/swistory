import type { SessionClaims } from "./claims";

const RECENT_SECONDS = 15 * 60;
const CLOCK_SKEW_SECONDS = 60;

/** Whether the person signed in within the last 15 minutes, by the newest entry in `amr`. */
export function signedInRecently({ amr }: Pick<SessionClaims, "amr">, nowSeconds: number): boolean {
  if (!Array.isArray(amr)) return false;

  const times = amr
    .map((entry) => (entry as { timestamp?: unknown } | null)?.timestamp)
    .filter((time) => typeof time === "number");
  if (times.length === 0) return false;

  const age = nowSeconds - Math.max(...times);
  return age <= RECENT_SECONDS && age >= -CLOCK_SKEW_SECONDS;
}
