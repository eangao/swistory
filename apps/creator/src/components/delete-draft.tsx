"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { deleteDraft } from "@/server/create-actions";
import type { DeleteAnswer } from "@/server/drafts";

const MESSAGES: Record<Exclude<DeleteAnswer["status"], "deleted">, string> = {
  gone: "This draft is already gone.",
  started: "This book has already been started, so it cannot be deleted here.",
  error: "We could not delete that. Try again.",
};

function ConfirmPanel({ bookId, words, onClose }: { bookId: string; words: string; onClose: () => void }) {
  const question = useRef<HTMLParagraphElement>(null);
  const named = useId();
  const [answer, setAnswer] = useState<DeleteAnswer["status"] | null>(null);
  const [deleting, startDeleting] = useTransition();
  // Once gone, the card leaves with the next render of the page, and there is nothing to press for.
  const gone = answer === "deleted";

  // The button that opened this is gone, and the question should be read first.
  useEffect(() => question.current?.focus(), []);

  function confirm() {
    if (deleting || gone) return;
    setAnswer(null);
    startDeleting(async () => {
      try {
        const { status } = await deleteDraft({ bookId });
        setAnswer(status);
        // This card is about to go, and focus with it, so it is put somewhere that stays.
        if (status === "deleted") document.getElementById("my-books")?.focus();
      } catch (error) {
        unstable_rethrow(error);
        setAnswer("error");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-swi-field border-(length:--swi-border-width) border-swi-danger p-3">
      <p
        ref={question}
        tabIndex={-1}
        aria-describedby={named}
        className="rounded-swi-chip font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        Delete this draft? This cannot be undone.
      </p>
      <p id={named} className="text-swi-ink-muted wrap-anywhere">
        {words}
      </p>
      {answer && answer !== "deleted" && <Alert>{MESSAGES[answer]}</Alert>}
      <div className="flex flex-wrap gap-2">
        {/* It keeps focus while it works, so the next thing said is heard from here. */}
        <Button
          size="sm"
          disabled={deleting || gone}
          focusableWhenDisabled
          onClick={confirm}
          className="bg-swi-danger hover:bg-swi-danger/90 data-disabled:opacity-50"
        >
          Delete
        </Button>
        <Button size="sm" variant="outline" disabled={deleting || gone} onClick={onClose}>
          Keep it
        </Button>
      </div>
    </div>
  );
}

export function DeleteDraft({ bookId, words }: { bookId: string; words: string }) {
  const [open, setOpen] = useState(false);
  // The button takes focus when somebody comes back to it, not when the page opens.
  const [cameBack, setCameBack] = useState(false);

  if (open) {
    return (
      <ConfirmPanel
        bookId={bookId}
        words={words}
        onClose={() => {
          setCameBack(true);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      autoFocus={cameBack}
      onClick={() => setOpen(true)}
      className="text-swi-danger"
    >
      Delete
      {/* Named by its draft, so a list of buttons can be told apart. */}
      <span className="sr-only">: {words}</span>
    </Button>
  );
}
