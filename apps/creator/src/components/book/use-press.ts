"use client";

import { useState } from "react";
import { useAsk } from "@/components/use-ask";
import type { BookShown } from "@/lib/book-shown";
import { PRESS_WORDS, type PressAnswer } from "./messages";
import type { BookHold } from "./use-book";

/** Said only while the screen does not show the change itself. */
const SHOWN_BY_THE_BOOK: readonly PressAnswer["status"][] = ["look_again", "no_price"];

/** What is on the screen, without the addresses, which change by themselves. */
const looksOf = (shown: BookShown) => JSON.stringify(shown, (name, value: unknown) => (name === "url" ? undefined : value));

/**
 * One button that starts work on a book, or stops it. After any answer the book is read again, so that
 * the button shows the price of now, and only then is the button on again.
 */
export function usePress({ shown, refresh }: Pick<BookHold, "shown" | "refresh">): {
  working: boolean;
  /** What to say by the button. */
  trouble: string | null;
  press(call: () => Promise<PressAnswer>): Promise<void>;
} {
  const ask = useAsk();
  const [working, setWorking] = useState(false);
  const [ended, setEnded] = useState<{ status: PressAnswer["status"]; pressedOn: string } | null>(null);

  async function press(call: () => Promise<PressAnswer>) {
    if (working) return;
    const pressedOn = looksOf(shown);
    setEnded(null);
    setWorking(true);
    const answer = await ask<PressAnswer>(call, { status: "error" });
    // The page is on its way out.
    if (!answer) return;
    await refresh();
    setEnded({ status: answer.status, pressedOn });
    setWorking(false);
  }

  const isShown = ended !== null && SHOWN_BY_THE_BOOK.includes(ended.status) && looksOf(shown) !== ended.pressedOn;
  return { working, trouble: ended && !isShown ? PRESS_WORDS[ended.status] : null, press };
}
