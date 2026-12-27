"use client";

import { useId, useRef, type RefObject } from "react";
import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@swistory/ui/components/alert";
import { Button, buttonVariants } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { approveAllHint, canApproveAll, seenBook } from "@/lib/review-rules";
import type { ApproveAnswer } from "@/server/approvals";
import { approveAll } from "@/server/book-edit-actions";
import { approveTrouble } from "./approve-part";
import { TitleTrouble } from "./cover-picture";
import { Question, useQuestion } from "./question";
import type { BookHold } from "./use-book";
import { useFocusAfter } from "./use-focus-after";
import { useSend } from "./use-send";

const WIDE = "min-h-13 w-full py-2 text-center leading-tight whitespace-normal";

/** "Approve all and open book". It asks first, and sends everything as it is shown. */
export function ApproveAll({ hold, unsaved }: { hold: BookHold; unsaved: boolean }) {
  const { id: bookId, state } = hold.shown.book;

  if (state === "approved" && !unsaved) {
    return (
      <Link href={`/books/${bookId}/read` as Route} className={cn(buttonVariants(), WIDE)}>
        Read the book
      </Link>
    );
  }
  // By itself, so that it starts anew, with nothing open, when it takes the link's place.
  return <AskForAll hold={hold} unsaved={unsaved} />;
}

function AskForAll({ hold, unsaved }: { hold: BookHold; unsaved: boolean }) {
  const { shown } = hold;
  const bookId = shown.book.id;
  const hintId = useId();
  const said = useRef<HTMLDivElement>(null);
  const question = useQuestion();
  const { working, answer, send, forget } = useSend<ApproveAnswer>(hold.refresh);
  const trouble = approveTrouble(answer, "This book changed. Please look again.");
  const hint = approveAllHint(shown, unsaved);
  const canApprove = canApproveAll(shown, unsaved);

  // Closed, not hidden: it would come back by itself, and take focus from where the grown-up works.
  if (question.isOpen && !canApprove) question.close({ quietly: true });

  async function approve() {
    const ended = await send(() => approveAll({ bookId, seen: seenBook(shown) }), { status: "error" });
    // Approved: the page is on its way to Read mode. Otherwise the book is to be looked at first.
    if (ended) question.close({ quietly: true });
  }

  return (
    <div className="flex flex-col gap-3">
      <TitleTrouble hold={hold} />
      {/* Focus comes here when the question goes by itself. */}
      <div ref={said} tabIndex={-1} className="rounded-swi-field outline-none">
        {trouble && <Alert>{trouble}</Alert>}
      </div>
      {question.isOpen ? (
        <Asking focusAfter={said} working={working} onConfirm={approve} onDismiss={() => question.close()} />
      ) : (
        <Button
          {...question.opener}
          disabled={working || !canApprove}
          aria-describedby={hint ? hintId : undefined}
          onClick={() => {
            forget();
            question.opener.onClick();
          }}
          className={WIDE}
        >
          Approve all and open book
        </Button>
      )}
      {hint && (
        <p id={hintId} className="text-sm text-swi-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

function Asking({
  focusAfter,
  ...asked
}: {
  focusAfter: RefObject<HTMLElement | null>;
  working: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const part = useFocusAfter(focusAfter);

  return (
    <div ref={part}>
      <Question
        words="Approve every page and the cover? Do this only if you have looked at each one."
        confirm="Approve all"
        dismiss="Not yet"
        {...asked}
      />
    </div>
  );
}
