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
    // Runs while the part is still on the page. `next` is looked up only then: where it is drawn after
    // the part, it is not there yet when the part comes.
    const moveOn = () => {
      if (element?.contains(document.activeElement)) next.current?.focus();
    };
    return moveOn;
  }, [next]);
  return part;
}
