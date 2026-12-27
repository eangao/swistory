"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Spinner } from "@/components/create/spinner";
import { START_WORDS } from "@/lib/review-rules";
import type { EditAnswer } from "@/server/book-edits";
import type { BookHold } from "./use-book";
import { useFocusAfter } from "./use-focus-after";
import { useKeepsFocus } from "./use-keeps-focus";
import { useSend } from "./use-send";

/** Why words were not saved, or null. */
function troubleOf(answer: EditAnswer | null, changed: string, busy: string): string | null {
  switch (answer?.status) {
    case undefined:
    case "saved":
      return null;
    case "refused":
      return answer.reason;
    case "busy":
      return busy;
    case "error":
      return START_WORDS.error;
    default:
      return changed;
  }
}

/**
 * "Save words" and "Put back" under a box, there while what is typed differs from what is saved, and
 * what became of the last save. The one who draws this keeps what is typed: it stays until the book
 * that is read has it, so the old words are never seen in between.
 */
export function SaveChange({
  what,
  refresh,
  isChanged,
  canSave,
  held = null,
  changed,
  save,
  onPutBack,
  busy = START_WORDS.busy,
  onWorking,
}: {
  /** Names the buttons: "Save words", "Put back the words". */
  what: "words" | "label" | "questions" | "title";
  refresh: BookHold["refresh"];
  isChanged: boolean;
  /** What is typed can be saved now. The box says why not. */
  canSave: boolean;
  /** Why nothing can be saved now, whatever is typed. */
  held?: string | null;
  /** Said when the book is no longer as it was shown. */
  changed: string;
  save: () => Promise<EditAnswer>;
  onPutBack: () => void;
  /** Said when a job holds what was to be saved. */
  busy?: string;
  /** Told when a save begins and ends. Must be the same function at every draw. */
  onWorking?: (working: boolean) => void;
}) {
  const { working, answer, send, forget } = useSend<EditAnswer>(refresh);
  const [isPutBack, setIsPutBack] = useState(false);
  const said = useRef<HTMLParagraphElement>(null);
  const isSaved = answer?.status === "saved" && !isChanged;
  const isStale = answer?.status === "look_again" || answer?.status === "gone";
  // Once nothing is left to save, only a book that changed is still news.
  const trouble = isChanged || isStale ? troubleOf(answer, changed, busy) : null;

  useEffect(() => onWorking?.(working), [onWorking, working]);

  let status: string | null = null;
  if (working) status = "Saving...";
  else if (isSaved) status = "Saved";
  else if (isPutBack && !isChanged) status = "Put back";

  return (
    <>
      {trouble && <Alert className="wrap-anywhere">{trouble}</Alert>}
      {isChanged && held && <p className="text-sm text-swi-ink-muted">{held}</p>}
      {isChanged && (
        <Buttons
          what={what}
          working={working}
          canSave={canSave && !held}
          focusAfter={said}
          onSave={() => {
            setIsPutBack(false);
            void send(save, { status: "error" });
          }}
          onPutBack={() => {
            forget();
            setIsPutBack(true);
            onPutBack();
          }}
        />
      )}
      {/* Always there, so a screen reader hears what is put into it, and focus has a place to go. */}
      <p
        ref={said}
        role="status"
        tabIndex={-1}
        className={
          isSaved
            ? "self-start rounded-swi-chip text-sm font-bold text-swi-success outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
            : "sr-only"
        }
      >
        {status}
      </p>
    </>
  );
}

function Buttons({
  what,
  working,
  canSave,
  focusAfter,
  onSave,
  onPutBack,
}: {
  what: string;
  working: boolean;
  canSave: boolean;
  focusAfter: RefObject<HTMLElement | null>;
  onSave: () => void;
  onPutBack: () => void;
}) {
  const part = useFocusAfter(focusAfter);
  const keepsFocus = useKeepsFocus(working);

  return (
    <div ref={part} className="flex flex-wrap gap-2">
      {/* It keeps focus while it works, and if it goes off afterwards, so what is said next is heard from here. */}
      <Button
        size="sm"
        disabled={working || !canSave}
        {...keepsFocus}
        onClick={onSave}
        className="data-disabled:opacity-50"
      >
        {working && <Spinner />}
        {`Save ${what}`}
      </Button>
      <Button size="sm" variant="ghost" disabled={working} onClick={onPutBack}>
        Put back <span className="sr-only">the {what}</span>
      </Button>
    </div>
  );
}
