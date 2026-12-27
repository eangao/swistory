"use client";

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { isBeingMade, screenOf, type BookShown } from "@/lib/book-shown";
import { MakingScreen } from "./making-screen";
import { UnreachableLine } from "./messages";
import { ReviewScreen } from "./review-screen";
import { useBook } from "./use-book";

const TURNED = {
  review: "Your story book is ready to check.",
  making: "Your story book is being made.",
};

/** `/books/<id>`: the making screen or review, whichever the book needs now. */
export function BookScreen({ initial, check }: { initial: BookShown; check: boolean }) {
  const hold = useBook(initial);
  const screen = screenOf(hold.shown, { check });
  const hadFocus = useRef(false);

  // Said when the screen turns by itself, not when a link was followed to the other one.
  const [last, setLast] = useState<{ screen: typeof screen; check: boolean; said: string | null }>({
    screen,
    check,
    said: null,
  });
  if (last.screen !== screen || last.check !== check) {
    setLast({ screen, check, said: last.check === check ? TURNED[screen] : null });
  }

  return (
    <>
      <UnreachableLine unreachable={hold.unreachable} />
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {last.said}
      </p>
      <Turning key={screen} hadFocus={hadFocus}>
        {screen === "making" ? (
          <MakingScreen hold={hold} />
        ) : (
          <ReviewScreen hold={hold} lookOnly={isBeingMade(hold.shown)} />
        )}
      </Turning>
    </>
  );
}

/** One of the two screens. When it goes with focus inside it, the next one's heading takes the focus. */
function Turning({ hadFocus, children }: { hadFocus: RefObject<boolean>; children: ReactNode }) {
  const part = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = part.current;
    if (hadFocus.current) element?.querySelector("h1")?.focus();
    // Runs while the screen is still on the page.
    return () => {
      hadFocus.current = element?.contains(document.activeElement) ?? false;
    };
  }, [hadFocus]);

  return (
    <div ref={part} className="contents">
      {children}
    </div>
  );
}
