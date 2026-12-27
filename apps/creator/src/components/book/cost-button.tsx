"use client";

import { useId, type ComponentProps } from "react";
import { Button } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";
import { pressWords } from "@/lib/making-words";
import { START_WORDS } from "@/lib/review-rules";
import type { BookCost } from "@/server/book-costs";
import { useKeepsFocus } from "./use-keeps-focus";

/** A button that starts work, with what it costs. Off when no price row says. */
export function CostButton({
  label,
  free,
  cost,
  disabled = false,
  working = false,
  onPress,
  className,
  ...look
}: {
  label: string;
  free: boolean;
  /** Not looked at when it is free. */
  cost: BookCost | null;
  disabled?: boolean;
  working?: boolean;
  /** Is given the cost the button shows, null for free, which the server compares with the price now. */
  onPress: (shownCost: BookCost | null) => void;
} & Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  const noteId = useId();
  const shownCost = free ? null : cost;
  const isPriced = free || cost !== null;
  const keepsFocus = useKeepsFocus(working);

  return (
    <div className="flex max-w-full min-w-0 flex-col items-start gap-1.5">
      {/* It keeps focus while it works, and if it goes off afterwards, so what is said next is heard from here. */}
      <Button
        {...look}
        disabled={disabled || working || !isPriced}
        {...keepsFocus}
        aria-describedby={isPriced ? undefined : noteId}
        onClick={() => onPress(shownCost)}
        className={cn("max-w-full py-2 leading-tight text-balance whitespace-normal data-disabled:opacity-50", className)}
      >
        {working && <Spinner />}
        {isPriced ? pressWords(label, shownCost) : label}
      </Button>
      {!isPriced && (
        <p id={noteId} className="text-swi-ink-muted">
          {START_WORDS.no_price}
        </p>
      )}
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {working ? "Starting..." : null}
      </p>
    </div>
  );
}
