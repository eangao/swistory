"use client";

import { useState } from "react";
import type { BookShown } from "@/lib/book-shown";
import { PRESS_WORDS, type PressAnswer } from "./messages";
import type { BookHold } from "./use-book";
import { useSend } from "./use-send";

/** Said only while the screen does not show the change itself. */
const SHOWN_BY_THE_BOOK: readonly PressAnswer["status"][] = ["look_again", "no_price"];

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
  const { working, answer, send } = useSend<PressAnswer>(refresh);
  const [pressedOn, setPressedOn] = useState("");

  async function press(call: () => Promise<PressAnswer>) {
    if (working) return undefined;
    setPressedOn(looksOf(shown));
    return send(call, { status: "error" });
  }

  const isShown = answer !== null && SHOWN_BY_THE_BOOK.includes(answer.status) && looksOf(shown) !== pressedOn;
  let trouble: string | null = null;
  if (answer && !isShown) {
    if (answer.status === "refused") trouble = answer.reason;
    else trouble = answer.status === "busy" ? busy : PRESS_WORDS[answer.status];
  }
  return { working, trouble, press };
}
