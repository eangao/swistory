"use client";

import { useEffect, useId, useRef } from "react";
import { MAX_CHARACTERS } from "@swistory/story-engine/contract";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { TextBox } from "@/components/create/text-box";
import { MOST_QUESTIONS } from "@/lib/book-limits";
import { saveBookQuestions } from "@/server/book-edit-actions";
import { SaveChange } from "./save-change";
import type { BookHold } from "./use-book";
import type { KeptChanges } from "./use-kept-changes";

/** The end of the book: the closing verse, and the questions to talk about. */
export function LastPage({ hold, kept, lookOnly }: { hold: BookHold; kept: KeptChanges; lookOnly: boolean }) {
  const { closingVerse } = hold.shown;

  return (
    <Card as="section" aria-label="Last page" className="flex min-w-0 flex-col gap-5 p-4 sm:p-5">
      <h2 className="font-display text-2xl font-bold">Last page</h2>
      {closingVerse && (
        <div className="flex flex-col gap-2 rounded-swi-field bg-swi-accent-tint p-4">
          <h3 className="font-bold">Closing verse</h3>
          {closingVerse.words && (
            <blockquote className="text-lg whitespace-pre-line wrap-anywhere">{closingVerse.words}</blockquote>
          )}
          <p className="text-sm text-swi-ink-muted wrap-anywhere">{`${closingVerse.reference} · ${closingVerse.bible}`}</p>
        </div>
      )}
      <Questions hold={hold} kept={kept} lookOnly={lookOnly} />
    </Card>
  );
}

function Questions({ hold, kept, lookOnly }: { hold: BookHold; kept: KeptChanges; lookOnly: boolean }) {
  const id = useId();
  const part = useRef<HTMLDivElement>(null);
  /** The box to go to once the list is drawn again. */
  const goTo = useRef<number | null>(null);
  const { book } = hold.shown;
  const questions = kept.changes.questions ?? book.questions;
  const typed = questions.map((question) => question.trim());
  const isChanged = JSON.stringify(typed) !== JSON.stringify(book.questions.map((question) => question.trim()));
  const problem = isChanged && typed.some((question) => !question) ? "Write a question, or remove it" : null;

  // The button that was pressed may be gone.
  useEffect(() => {
    if (goTo.current === null) return;
    part.current?.querySelectorAll("textarea")[goTo.current]?.focus();
    goTo.current = null;
  }, [questions.length]);

  function put(list: string[], focus?: number) {
    goTo.current = focus ?? null;
    kept.setQuestions(list);
  }

  return (
    <div ref={part} className="flex min-w-0 flex-col gap-4">
      <h3 className="font-display text-xl font-bold">Talk about it</h3>
      {questions.map((question, index) => (
        // By its place: two may be the same, and nothing of a question is kept outside its words.
        <div key={index} className="flex min-w-0 flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${id}-${index}`} className="font-bold">
              {`Question ${index + 1}`}
            </label>
            {questions.length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={lookOnly}
                onClick={() =>
                  put(
                    questions.filter((_, other) => other !== index),
                    Math.min(index, questions.length - 2),
                  )
                }
              >
                Remove <span className="sr-only">{`question ${index + 1}`}</span>
              </Button>
            )}
          </div>
          <TextBox
            id={`${id}-${index}`}
            rows={2}
            max={MAX_CHARACTERS.question}
            value={question}
            readOnly={lookOnly}
            aria-invalid={problem && !question.trim() ? true : undefined}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={(event) => put(questions.map((other, place) => (place === index ? event.target.value : other)))}
            className="bg-swi-surface-soft read-only:bg-swi-track"
          />
        </div>
      ))}
      {questions.length < MOST_QUESTIONS && (
        <Button
          variant="outline"
          disabled={lookOnly}
          onClick={() => put([...questions, ""], questions.length)}
          className="self-start"
        >
          Add a question
        </Button>
      )}
      {/* Always there, so a screen reader hears what is put into it. */}
      <p id={`${id}-problem`} role="status" className={problem ? "text-sm font-bold text-swi-danger" : "sr-only"}>
        {problem}
      </p>
      <SaveChange
        what="questions"
        refresh={hold.refresh}
        isChanged={isChanged}
        canSave={!problem && !lookOnly}
        changed="This book changed. Please look again."
        save={() => saveBookQuestions({ bookId: book.id, questions: typed })}
        onPutBack={() => kept.setQuestions(null)}
      />
    </div>
  );
}
