import { z } from "zod";
import type { ProviderError } from "../providers";

// Why a job or a part failed. Codes only: a message can quote the words of a book.

export const failureCode = z.enum([
  "passage_missing",
  "provider_down",
  "provider_refused",
  "provider_problem",
  "picture_blocked",
  "run_lost",
  "run_failed",
]);
export type FailureCode = z.infer<typeof failureCode>;

export function failureOf(error: ProviderError): FailureCode {
  if (error.code === "provider_unavailable") return "provider_down";
  if (error.code === "provider_refused") return "provider_refused";
  return "provider_problem";
}

/** For a log: the first code on the error or what caused it, else its class. Never its message. */
export function codeOf(error: unknown): string {
  const seen = new Set<unknown>();
  for (let next = error; next instanceof Object && !seen.has(next); next = (next as { cause?: unknown }).cause) {
    seen.add(next);
    const { code } = next as { code?: unknown };
    if (typeof code === "string") return code;
  }
  return error instanceof Object ? error.constructor.name : "unknown";
}
