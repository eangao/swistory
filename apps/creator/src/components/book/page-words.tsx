"use client";

import { useId, useState } from "react";
import { AGE_BANDS, countWords, MAX_CHARACTERS } from "@swistory/story-engine/contract";
import { Spinner } from "@/components/create/spinner";
import { TextBox } from "@/components/create/text-box";
import { ageLabel } from "@/lib/labels";
import { canChange, START_WORDS } from "@/lib/review-rules";
import { savePageWords } from "@/server/book-edit-actions";
import { SaveChange } from "./save-change";
import type { BookHold } from "./use-book";
import type { KeptChanges } from "./use-kept-changes";

/** The words of a page, which can be changed by hand. */
export function PageWords({
  hold,
  pageNumber,
  kept,
  lookOnly,
  isRewriting,
}: {
  hold: BookHold;
  pageNumber: number;
  kept: KeptChanges;
  lookOnly: boolean;
  /** New words are on their way: what is typed now would hide them. */
  isRewriting: boolean;
}) {
  const id = useId();
  const { book, parts } = hold.shown;
  const page = book.pages[pageNumber - 1]!;
  // Words saved by hand end the matter of a rewrite that failed, until the next one.
  const [isSavedSince, setIsSavedSince] = useState(false);
  if (isSavedSince && isRewriting) setIsSavedSince(false);
  const typed = kept.changes.words[page.id] ?? page.text;
  const text = typed.trim();
  const isChanged = text !== page.text.trim();
  const most = AGE_BANDS[book.ageBand].maxWordsPerPage;
  const count = countWords(typed);

  let problem: string | null = null;
  if (isChanged && count === 0) problem = "Write the words of this page";
  else if (isChanged && count > most) problem = `At most ${most} words for ${ageLabel(book.ageBand).toLowerCase()}`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="font-bold">
        {`Words on page ${pageNumber}`}
      </label>
      <TextBox
        id={id}
        rows={4}
        max={MAX_CHARACTERS.pageText}
        value={typed}
        // Not disabled: these are the words to read before the page is approved.
        readOnly={lookOnly || isRewriting}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-count ${id}-problem`}
        onChange={(event) => kept.setWords(page.id, event.target.value)}
        className="bg-swi-surface-soft read-only:bg-swi-track"
      />
      <div className="flex flex-wrap justify-between gap-x-3 text-sm">
        {/* Always there, so a screen reader hears what is put into it. */}
        <p id={`${id}-problem`} role="status" className="font-bold text-swi-danger">
          {problem}
        </p>
        <p id={`${id}-count`} className="ml-auto text-swi-ink-muted">
          {`${count} of ${most} words`}
        </p>
      </div>
      <p role="status" className={isRewriting ? "flex items-center gap-2 font-bold text-swi-accent-ink" : "sr-only"}>
        {isRewriting && (
          <>
            <Spinner />
            Writing new words...
          </>
        )}
      </p>
      {parts.pages[pageNumber - 1]?.wordsFailure && !isRewriting && !isSavedSince && !page.approved && (
        <p className="font-bold text-swi-warning-ink">
          The words could not be rewritten. Your picture credit came back.
        </p>
      )}
      {isChanged && (
        <p className="text-sm text-swi-ink-muted">
          {"Please use your own words here. Most Bible versions need their publisher's permission."}
        </p>
      )}
      <SaveChange
        what="words"
        refresh={hold.refresh}
        isChanged={isChanged}
        canSave={!problem && !lookOnly}
        held={lookOnly || canChange(hold.shown, pageNumber) ? null : START_WORDS.busy}
        changed="This page changed. Please look again."
        save={async () => {
          const answer = await savePageWords({ bookId: book.id, pageId: page.id, text });
          if (answer.status === "saved") setIsSavedSince(true);
          return answer;
        }}
        onPutBack={() => kept.setWords(page.id, page.text)}
      />
    </div>
  );
}
