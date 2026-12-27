"use client";

import { useId } from "react";
import { countWords } from "@swistory/story-engine/contract";
import { Input } from "@swistory/ui/components/input";
import { canChange, START_WORDS } from "@/lib/review-rules";
import { savePageTapLabel } from "@/server/book-edit-actions";
import { SaveChange } from "./save-change";
import type { BookHold } from "./use-book";
import type { KeptChanges } from "./use-kept-changes";

/** The contract's limits of a tap label. */
const MOST_WORDS = 4;
const MOST_LETTERS = 80;

/** What the child is asked to tap. Only the words: the object and its spot stay as they are. */
export function TapLabel({
  hold,
  pageNumber,
  kept,
  lookOnly,
}: {
  hold: BookHold;
  pageNumber: number;
  kept: KeptChanges;
  lookOnly: boolean;
}) {
  const id = useId();
  const { book } = hold.shown;
  const page = book.pages[pageNumber - 1]!;
  const saved = page.tapTarget.label;
  const typed = kept.changes.labels[page.id] ?? saved;
  const label = typed.trim();
  const isChanged = label !== saved.trim();

  let problem: string | null = null;
  if (isChanged && !label) problem = "Write what the child taps";
  else if (isChanged && countWords(label) > MOST_WORDS) problem = "At most four words";

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="font-bold wrap-anywhere">
        {/* As Read mode says it. */}
        {`What the child taps: ${label ? `Tap ${label}!` : ""}`}
      </label>
      <Input
        id={id}
        value={typed}
        maxLength={MOST_LETTERS}
        readOnly={lookOnly}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-problem`}
        onChange={(event) => kept.setLabel(page.id, event.target.value)}
        className="bg-swi-surface-soft read-only:bg-swi-track"
      />
      {/* Always there, so a screen reader hears what is put into it. */}
      <p id={`${id}-problem`} role="status" className={problem ? "text-sm font-bold text-swi-danger" : "sr-only"}>
        {problem}
      </p>
      <SaveChange
        what="label"
        refresh={hold.refresh}
        isChanged={isChanged}
        canSave={!problem && !lookOnly}
        held={lookOnly || canChange(hold.shown, pageNumber) ? null : START_WORDS.busy}
        changed="This page changed. Please look again."
        save={() => savePageTapLabel({ bookId: book.id, pageId: page.id, label })}
        onPutBack={() => kept.setLabel(page.id, saved)}
      />
    </div>
  );
}
