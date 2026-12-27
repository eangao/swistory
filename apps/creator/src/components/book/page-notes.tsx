"use client";

import { useId, useRef, useState } from "react";
import type { BookView } from "@swistory/story-engine/contract";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { Spinner } from "@/components/create/spinner";
import { useAsk } from "@/components/use-ask";
import { failureWords } from "@/lib/making-words";
import { START_WORDS } from "@/lib/review-rules";
import { readPassage } from "@/server/book-edit-actions";
import type { PassageAnswer } from "@/server/book-edits";

/** Where the page leads to on a narrow screen, on which this comes after it. */
export const NOTES_ID = "passage-notes";

/** What the check found added on a page. Undefined until it has run, and for a story that is not from the Bible. */
export const notesOf = ({ kind, faithfulness }: BookView, pageNumber: number) =>
  kind === "bible" ? faithfulness?.filter((note) => note.pageNumber === pageNumber) : undefined;

/**
 * Beside a page of a Bible story: what the check found added to the passage, and the passage itself.
 * `pageNumber` is null for the last page, which is not checked.
 */
export function PageNotes({ book, pageNumber }: { book: BookView; pageNumber: number | null }) {
  if (book.kind !== "bible") return null;
  const notes = pageNumber === null ? undefined : notesOf(book, pageNumber);

  return (
    <Card
      as="section"
      id={NOTES_ID}
      tabIndex={-1}
      aria-label="The Bible passage"
      className="flex min-w-0 scroll-mt-4 flex-col items-start gap-3 p-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid sm:p-5"
    >
      {notes && (
        <>
          <h2 className="font-display text-xl font-bold">Added to the Bible passage</h2>
          {notes.length > 0 ? (
            <ul className="flex list-disc flex-col gap-2 pl-5 wrap-anywhere">
              {notes.map(({ note }, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          ) : (
            <p>Nothing added that we could find.</p>
          )}
          <p className="text-sm text-swi-ink-muted">
            These notes are from the last check of this page. Words you change by hand are not checked again.
          </p>
        </>
      )}
      <Passage bookId={book.id} />
    </Card>
  );
}

/** "Read the passage": its own words, asked for at the first press and then kept. */
function Passage({ bookId }: { bookId: string }) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const ask = useAsk();
  const [isOpen, setIsOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [answer, setAnswer] = useState<PassageAnswer | null>(null);
  const passage = answer?.status === "found" ? answer : null;

  async function open() {
    if (reading) return;
    setIsOpen(true);
    if (passage) return;
    setAnswer(null);
    setReading(true);
    const ended = await ask<PassageAnswer>(() => readPassage({ bookId }), { status: "error" });
    if (!ended) return;
    setAnswer(ended);
    setReading(false);
  }

  function close() {
    setIsOpen(false);
    opener.current?.focus();
  }

  const isShown = isOpen && passage !== null;
  return (
    <>
      {/* It keeps focus while it works, so what is said next is heard from here. */}
      <Button
        ref={opener}
        variant="outline"
        aria-expanded={isShown}
        aria-controls={isShown ? id : undefined}
        disabled={reading}
        focusableWhenDisabled
        onClick={isShown ? close : open}
        className="data-disabled:opacity-50"
      >
        {reading && <Spinner />}
        Read the passage
      </Button>
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {reading ? "Opening the passage..." : isShown ? "The passage is open." : null}
      </p>
      {answer?.status === "not_found" && <Alert>{failureWords("passage_missing")}</Alert>}
      {answer?.status === "error" && <Alert>{START_WORDS.error}</Alert>}
      {isShown && (
        <section
          id={id}
          aria-label="The passage"
          className="flex w-full min-w-0 flex-col items-start gap-3 rounded-swi-field bg-swi-accent-tint p-4"
        >
          <div>
            <h3 className="font-bold wrap-anywhere">{passage.reference}</h3>
            <p className="text-sm text-swi-ink-muted">{passage.bible}</p>
          </div>
          <blockquote className="whitespace-pre-line wrap-anywhere">{passage.text}</blockquote>
          {passage.absent.length > 0 && (
            <p className="text-sm text-swi-ink-muted">{`Not in this Bible: ${passage.absent.join(", ")}`}</p>
          )}
          <Button size="sm" variant="outline" onClick={close}>
            Close
          </Button>
        </section>
      )}
    </>
  );
}
