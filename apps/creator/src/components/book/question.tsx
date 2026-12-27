"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";

/** Asks before something is done, in the place of the button that opened it. */
export function Question({
  words,
  confirm,
  dismiss,
  danger = false,
  working,
  onConfirm,
  onDismiss,
  children,
}: {
  words: string;
  confirm: string;
  dismiss: string;
  /** What is confirmed takes something away. */
  danger?: boolean;
  working: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  /** Said between the question and its buttons, such as why it could not be done. */
  children?: ReactNode;
}) {
  const question = useRef<HTMLParagraphElement>(null);
  const questionId = useId();

  // The button that opened this is gone, and the question should be read first.
  useEffect(() => question.current?.focus(), []);

  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className={cn(
        "flex w-full min-w-0 flex-col gap-3 rounded-swi-field border-(length:--swi-border-width) bg-swi-surface p-4",
        danger ? "border-swi-danger" : "border-swi-border-strong",
      )}
    >
      <p
        ref={question}
        id={questionId}
        tabIndex={-1}
        className="rounded-swi-chip font-bold wrap-anywhere outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        {words}
      </p>
      {children}
      <div className="flex flex-wrap gap-2">
        {/* It keeps focus while it works, so the next thing said is heard from here. */}
        <Button
          size="sm"
          disabled={working}
          focusableWhenDisabled
          onClick={onConfirm}
          className={cn("data-disabled:opacity-50", danger && "bg-swi-danger hover:bg-swi-danger/90")}
        >
          {working && <Spinner />}
          {confirm}
        </Button>
        <Button size="sm" variant="outline" disabled={working} onClick={onDismiss}>
          {dismiss}
        </Button>
      </div>
    </div>
  );
}

/**
 * Whether a Question is open, and what its opener needs. The opener is drawn only while it is closed,
 * and takes focus when somebody comes back to it, not when the page opens.
 */
export function useQuestion(): {
  isOpen: boolean;
  /** Focus goes back to the opener, unless it is closed quietly: by an answer that came late. */
  close(how?: { quietly: boolean }): void;
  opener: { autoFocus: boolean; onClick(): void };
} {
  const [isOpen, setIsOpen] = useState(false);
  const [cameBack, setCameBack] = useState(false);

  return {
    isOpen,
    close: (how) => {
      setCameBack(!how?.quietly);
      setIsOpen(false);
    },
    opener: { autoFocus: cameBack, onClick: () => setIsOpen(true) },
  };
}
