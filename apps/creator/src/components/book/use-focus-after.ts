import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * For a part that goes once its button has done its work: focus inside it moves on to `next`, which stays.
 * Focus that is elsewhere is left there. Gives the ref for the part, which must be drawn by the same
 * component as this is called in, so that both go together.
 */
export function useFocusAfter(next: RefObject<HTMLElement | null>): RefObject<HTMLDivElement | null> {
  const part = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = part.current;
    const after = next.current;
    // Runs while the part is still on the page.
    return () => {
      if (element?.contains(document.activeElement)) after?.focus();
    };
  }, [next]);
  return part;
}
