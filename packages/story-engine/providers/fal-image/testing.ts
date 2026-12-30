// For tests only: recorded answers, and a service that plays them.
import { readFileSync } from "node:fs";

type Step = "submit" | "status" | "result" | "cancel";

/** The name of a recorded answer, or what the service does instead of answering well. */
export type Answer = string | ((init: RequestInit | undefined) => Response | Promise<Response>);

export type Sent = { step: Step; method: string; url: string; headers: Headers; body: unknown };

/** The answer kept in `recorded/<name>.json`. */
export function recorded(name: string): Response {
  const text = readFileSync(new URL(`./recorded/${name}.json`, import.meta.url), "utf8");
  const { status, body } = JSON.parse(text) as { status: number; body: unknown };
  return Response.json(body, { status });
}

function stepOf(method: string, url: string): Step {
  if (method === "POST") return "submit";
  if (method === "PUT") return "cancel";
  return new URL(url).pathname.endsWith("/status") ? "status" : "result";
}

/**
 * The service's queue as a `fetch`. Each step gives its answers in turn, and its last one again
 * after that. It keeps every request it got.
 */
export function playingQueue(answers: Partial<Record<Step, Answer[]>> = {}) {
  const steps: Record<Step, Answer[]> = {
    submit: ["submitted"],
    status: ["completed"],
    result: ["flux-3"],
    cancel: ["cancelled"],
    ...answers,
  };
  const sent: Sent[] = [];
  const sentTo = (step: Step) => sent.filter((each) => each.step === step);

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const step = stepOf(method, url);
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : null;
    sent.push({ step, method, url, headers: new Headers(init?.headers), body });
    const answer = steps[step][Math.min(sentTo(step).length, steps[step].length) - 1]!;
    return typeof answer === "string" ? recorded(answer) : answer(init);
  };
  return { fetch: fakeFetch, sent, sentTo };
}
