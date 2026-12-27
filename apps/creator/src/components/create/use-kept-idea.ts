"use client";

import { useEffect, useEffectEvent } from "react";
import { z } from "zod";
import type { StoryKind } from "@swistory/shared/db/values";
import { bookChoicesSchema } from "@swistory/story-engine/contract";

/** Each draft has a key of its own, and so has a new story. */
const keyOf = (bookId: string | null) => (bookId ? `swistory:create-idea:${bookId}` : "swistory:create-idea");
const keptSchema = z.object({ kind: bookChoicesSchema.shape.kind, idea: bookChoicesSchema.shape.idea });
type Kept = z.infer<typeof keptSchema>;

/** A browser may refuse storage, or hold anything in it. The idea is then only not kept. */
function readKept(key: string): Kept | null {
  try {
    return keptSchema.safeParse(JSON.parse(window.sessionStorage.getItem(key) ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

function writeKept(key: string, kept: Kept | null) {
  try {
    if (kept) window.sessionStorage.setItem(key, JSON.stringify(kept));
    else window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to do without storage.
  }
}

/**
 * Gives back the idea a reload would lose, once, after mount, to the draft it was typed in. Keeps the
 * kind and the idea while `keep` is true. A draft opens with its saved plan, so `keep` says nothing
 * about what was kept before.
 */
export function useKeptIdea({
  bookId,
  kind,
  idea,
  keep,
  onFound,
}: {
  bookId: string | null;
  kind: StoryKind;
  idea: string;
  keep: boolean;
  onFound: (kept: { kind: StoryKind; idea: string }) => void;
}): void {
  const key = keyOf(bookId);

  // Before the effect that writes, whose first run would drop what is kept.
  const giveBack = useEffectEvent(() => {
    const kept = readKept(key);
    if (kept) onFound(kept);
  });
  useEffect(() => giveBack(), []);

  // When the page is left, or a new story became a draft. A reload does not come here, so what is
  // kept outlives it.
  useEffect(() => () => writeKept(key, null), [key]);

  useEffect(() => writeKept(key, keep && idea.trim() ? { kind, idea } : null), [key, kind, idea, keep]);
}
