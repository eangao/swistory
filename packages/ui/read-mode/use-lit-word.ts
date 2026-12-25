"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { ReadPage } from "./read-book";
import type { ReadingState } from "./reading";
import { litWordAt, matchWords, type WordStart } from "./words";

/** The word the voice is on, from the sound's own clock. A paused word stays lit, to show the place. */
export function useLitWord(
  page: ReadPage | undefined,
  { voice, take }: Pick<ReadingState, "voice" | "take">,
  positionMs: () => number,
): number | null {
  const starts = useMemo(() => (page?.narration ? matchWords(page.text, page.narration.words) : null), [page]);
  // With its take, so that a new voice never starts on the last word of the one before.
  const [lit, setLit] = useState<{ take: number; word: number | null }>({ take: 0, word: null });
  const look = useEffectEvent((words: WordStart[]) => {
    const word = litWordAt(words, positionMs());
    if (word !== lit.word || take !== lit.take) setLit({ take, word });
  });

  useEffect(() => {
    if (voice !== "playing" || !starts) return;
    let frame = requestAnimationFrame(function onFrame() {
      look(starts);
      frame = requestAnimationFrame(onFrame);
    });
    return () => cancelAnimationFrame(frame);
  }, [voice, starts]);

  const holds = lit.take === take && (voice === "playing" || voice === "paused");
  return holds ? lit.word : null;
}
