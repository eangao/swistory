// For tests only: recorded answers, and an `Ask` that plays them.
import { readFileSync } from "node:fs";
import type { Ask, AskReply, AskRequest } from "./ask";

/** The reply kept in `recorded/<name>.json`. */
export function recorded(name: string): AskReply {
  return JSON.parse(readFileSync(new URL(`./recorded/${name}.json`, import.meta.url), "utf8")) as AskReply;
}

/** Answers with the replies in turn, and keeps the requests it got. */
export function playing(...replies: AskReply[]): Ask & { requests: AskRequest[] } {
  const requests: AskRequest[] = [];
  const ask: Ask = async (request) => {
    requests.push(request);
    const reply = replies[requests.length - 1];
    if (!reply) throw new Error(`There is no reply for request ${requests.length}`);
    return reply;
  };
  return Object.assign(ask, { requests });
}
