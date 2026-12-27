"use client";

import { useState } from "react";
import { useAsk } from "@/components/use-ask";
import type { BookHold } from "./use-book";

/**
 * One button that changes a book. After any answer the book is read again, and only then is the button
 * on again and the answer said, so that both belong to the book as it is now.
 */
export function useSend<T extends { status: string }>(
  refresh: BookHold["refresh"],
): {
  working: boolean;
  /** The last answer. Null while there is none. */
  answer: T | null;
  /** Gives the answer, or null when the page is on its way out. `lost` stands for one that never came. */
  send(call: () => Promise<T>, lost: T): Promise<T | null>;
  /** Forgets the last answer. */
  forget(): void;
} {
  const ask = useAsk();
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<T | null>(null);

  async function send(call: () => Promise<T>, lost: T) {
    if (working) return null;
    setAnswer(null);
    setWorking(true);
    const ended = await ask<T>(call, lost);
    if (!ended) return null;
    await refresh();
    setAnswer(ended);
    setWorking(false);
    return ended;
  }

  return { working, answer, send, forget: () => setAnswer(null) };
}
