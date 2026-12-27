"use client";

import { useEffect, useEffectEvent } from "react";
import { z } from "zod";
import type { StoryKind } from "@swistory/shared/db/values";
import { bookChoicesSchema } from "@swistory/story-engine/contract";

const KEY = "swistory:create-idea";
const keptSchema = z.object({ kind: bookChoicesSchema.shape.kind, idea: bookChoicesSchema.shape.idea });
type Kept = z.infer<typeof keptSchema>;

/** A browser may refuse storage, or hold anything in it. The idea is then only not kept. */
function readKept(): Kept | null {
  try {
    return keptSchema.safeParse(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

function writeKept(kept: Kept | null) {
  try {
    if (kept) window.sessionStorage.setItem(KEY, JSON.stringify(kept));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to do without storage.
  }
}

/** Gives back the idea a reload would lose, once, after mount. Keeps `idea` while `keep` is true. */
export function useKeptIdea({
  kind,
  idea,
  keep,
  onFound,
}: {
  kind: StoryKind;
  idea: string;
  keep: boolean;
  onFound: (kept: { kind: StoryKind; idea: string }) => void;
}): void {
  // Before the effect that writes, whose first run would drop what is kept.
  const giveBack = useEffectEvent(() => {
    const kept = keep ? readKept() : null;
    if (kept) onFound(kept);
  });
  useEffect(() => {
    giveBack();
    // A reload does not come here, so what is kept outlives it.
    return () => writeKept(null);
  }, []);

  useEffect(() => writeKept(keep && idea.trim() ? { kind, idea } : null), [kind, idea, keep]);
}
