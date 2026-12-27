import type { ChangeAnswer, StopAnswer, WorkAnswer } from "@/server/book-work";
import { START_WORDS } from "@/lib/review-rules";

// What every screen of a book can have to say.

export type PressAnswer = WorkAnswer | StopAnswer | ChangeAnswer;

/** For a screen of the whole book or its cover, where "this page" would be wrong. */
export const BOOK_BUSY = "Something is still being made for this book. Try again in a moment.";

/** What is said after a press. Null when it did what was asked. A refusal brings its own words. */
export const PRESS_WORDS: Record<Exclude<PressAnswer["status"], "refused">, string | null> = {
  ...START_WORDS,
  started: null,
  stopped: null,
  look_again: "This book changed. Please look again.",
};

/** The book could not be read for a while. Always there, so a screen reader hears what is put into it. */
export function UnreachableLine({ unreachable }: { unreachable: boolean }) {
  return (
    <p
      role="status"
      className={
        unreachable
          ? "rounded-swi-field border-(length:--swi-border-width) border-swi-accent-border bg-swi-accent-tint px-4 py-3 font-bold"
          : "sr-only"
      }
    >
      {unreachable ? "We cannot reach swiStories right now. Trying again." : null}
    </p>
  );
}
