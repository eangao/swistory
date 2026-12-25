"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";

const SWIPE_PX = 50;
/** This many times as far sideways as up or down; less is a scroll of the words. */
const SWIPE_SLANT = 1.5;
/** A browser sends the click of a press right after the finger lifts. */
const CLICK_AFTER_SWIPE_MS = 300;

const FIELD = "input, textarea, select, [contenteditable]:not([contenteditable=false])";

/** Turns the page by a swipe that starts in `stageRef`, and by the arrow keys anywhere. */
export function useTurning(
  stageRef: RefObject<HTMLElement | null>,
  { onNext, onBack }: { onNext: () => void; onBack: () => void },
): void {
  const turn = useEffectEvent((forward: boolean) => (forward ? onNext() : onBack()));

  useEffect(() => {
    let start: { id: number; x: number; y: number } | null = null;
    let swipedAt = -Infinity;
    // On the window, so that a finger is followed when it leaves the stage or the sheet under it goes.
    const listening = new AbortController();
    const { signal } = listening;
    const onStage = ({ target }: Event) => target instanceof Node && stageRef.current?.contains(target) === true;

    window.addEventListener(
      "pointerdown",
      (event) => {
        // The click of a swipe comes with no new press, so what follows this one is a tap.
        swipedAt = -Infinity;
        if (event.pointerType === "mouse") return;
        // A second finger makes it a pinch, wherever it lands.
        const alone = event.isPrimary && start === null;
        start = alone && onStage(event) ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
      },
      { signal },
    );
    window.addEventListener(
      "pointerup",
      (event) => {
        if (start?.id !== event.pointerId) return;
        const across = event.clientX - start.x;
        const down = event.clientY - start.y;
        start = null;
        if (Math.abs(across) < SWIPE_PX || Math.abs(across) < SWIPE_SLANT * Math.abs(down)) return;
        swipedAt = event.timeStamp;
        turn(across < 0);
      },
      { signal },
    );
    window.addEventListener(
      "pointercancel",
      () => {
        start = null;
      },
      { signal },
    );
    window.addEventListener(
      "click",
      (event) => {
        if (event.timeStamp - swipedAt > CLICK_AFTER_SWIPE_MS || !onStage(event)) return;
        // A swipe is not a tap.
        event.stopPropagation();
        event.preventDefault();
      },
      { signal, capture: true },
    );
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        // With another key it is the browser's own, and a held key turns once.
        if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.target instanceof Element && event.target.closest(FIELD)) return;
        turn(event.key === "ArrowRight");
      },
      { signal },
    );

    return () => listening.abort();
  }, [stageRef]);
}
