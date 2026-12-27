"use client";

import { useState } from "react";
import type { BookShown } from "@/lib/book-shown";
import { PRESS_WORDS, type PressAnswer } from "./messages";
import type { BookHold } from "./use-book";
import { useSend } from "./use-send";

/** Said only until the book looks different: the screen then shows the change itself. */
const SHOWN_BY_THE_BOOK: readonly PressAnswer["status"][] = ["busy", "look_again", "no_price"];

/** What is on the screen, without the addresses, which change by themselves. */
const looksOf = (shown: BookShown) => JSON.stringify(shown, (name, value: unknown) => (name === "url" ? undefined : value));

/** One button that starts work on a book, or stops it. The button then shows the price of now. */
export function usePress(
  { shown, refresh }: Pick<BookHold, "shown" | "refresh">,
  /** Said when something holds what was to be made. */
  busy = PRESS_WORDS.busy,
): {
  working: boolean;
  /** What to say by the button. */
  trouble: string | null;
  /** Gives the answer, or null when the page is on its way out. */
  press(call: () => Promise<PressAnswer>): Promise<PressAnswer | null | undefined>;
} {
  const { working, answer, send, forget } = useSend<PressAnswer>(refresh);
  const [pressedOn, setPressedOn] = useState("");

  async function press(call: () => Promise<PressAnswer>) {
    if (working) return undefined;
    setPressedOn(looksOf(shown));
    return send(call, { status: "error" });
  }

  // Forgotten for good, or it would be back once a job has ended and the book looks as it did.
  const isShown = answer !== null && SHOWN_BY_THE_BOOK.includes(answer.status) && looksOf(shown) !== pressedOn;
  if (isShown) forget();
  let trouble: string | null = null;
  if (answer && !isShown) {
    if (answer.status === "refused") trouble = answer.reason;
    else trouble = answer.status === "busy" ? busy : PRESS_WORDS[answer.status];
  }
  return { working, trouble, press };
}
