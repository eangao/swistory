"use client";

import { useEffect, useReducer, useRef } from "react";
import type { ReadBook } from "./read-book";
import { AT_THE_COVER, nextReading, type ReadingEvent, type ReadingState } from "./reading";
import { createVoice, type Voice } from "./voice";

/** How long the page stays after its voice has ended, before it turns by itself. */
export const WAIT_BEFORE_TURN_MS = 1500;

/** Joins the rules of the reading to the voice, the clock, and the window. */
export function useReading(book: ReadBook, autoPageTurn: boolean) {
  const voices = book.pages.map((page) => page.narration !== null);
  const [state, dispatch] = useReducer(
    (before: ReadingState, event: ReadingEvent) => nextReading(before, event, { voices, autoPageTurn }),
    AT_THE_COVER,
  );
  const { place, voice, take, waiting } = state;
  const url = book.pages[place - 1]?.narration?.url;
  const voiceRef = useRef<Voice | null>(null);

  useEffect(() => {
    const made = createVoice({
      onEnded: (ended) => dispatch({ type: "voice-ended", take: ended }),
      onFailed: (failed) => dispatch({ type: "voice-failed", take: failed }),
      onRefused: (refused) => dispatch({ type: "voice-refused", take: refused }),
      onInterrupted: () => dispatch({ type: "pause" }),
    });
    voiceRef.current = made;
    return () => {
      voiceRef.current = null;
      made.dispose();
    };
  }, []);

  useEffect(() => {
    if (voice === "playing" && url) voiceRef.current?.play({ url, take });
    else voiceRef.current?.pause();
  }, [voice, take, url]);

  useEffect(() => {
    if (!waiting) return;
    const wait = setTimeout(() => dispatch({ type: "wait-done" }), WAIT_BEFORE_TURN_MS);
    return () => clearTimeout(wait);
  }, [waiting]);

  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "hidden") dispatch({ type: "hidden" });
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return {
    state,
    dispatch,
    /** For the press itself: a phone lets a sound play later only when a press has started it. */
    readToMe() {
      const ahead = book.pages.slice(Math.max(place - 1, 0)).find((page) => page.narration);
      if (ahead?.narration) voiceRef.current?.unlock(ahead.narration.url);
      dispatch({ type: "read-to-me" });
    },
    positionMs: () => voiceRef.current?.positionMs() ?? 0,
  };
}
