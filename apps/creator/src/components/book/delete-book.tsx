"use client";

import { useState } from "react";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { useAsk } from "@/components/use-ask";
import { deleteStoryBook } from "@/server/book-actions";
import type { RemoveAnswer } from "@/server/book-work";
import { Question, useQuestion } from "./question";

const MESSAGES: Record<Exclude<RemoveAnswer["status"], "deleted">, string> = {
  busy: "Something is still being made for this book. Try again in a moment.",
  gone: "This book is already gone.",
  error: "We could not delete that. Try again.",
};

/** "Delete this book". Which states offer it is the screen's to say. */
export function DeleteBook({
  bookId,
  title,
  onRefused,
}: {
  bookId: string;
  title: string;
  /** The book is still there, and may not be as it is shown: read it again. */
  onRefused?: () => void;
}) {
  const question = useQuestion();
  const [deleting, setDeleting] = useState(false);
  const [answer, setAnswer] = useState<RemoveAnswer["status"] | null>(null);
  const ask = useAsk();

  async function remove() {
    if (deleting) return;
    setAnswer(null);
    setDeleting(true);
    const ended = await ask<RemoveAnswer>(() => deleteStoryBook({ bookId }), { status: "error" });
    // Deleted: the page is on its way to My books.
    if (!ended) return;
    setDeleting(false);
    setAnswer(ended.status);
    if (ended.status !== "deleted") onRefused?.();
  }

  if (!question.isOpen) {
    return (
      <Button variant="ghost" {...question.opener} className="text-swi-danger">
        Delete this book
      </Button>
    );
  }
  return (
    <Question
      words={`Delete ${title || "this book"}? This cannot be undone.`}
      confirm="Delete"
      dismiss="Keep it"
      danger
      working={deleting}
      onConfirm={remove}
      onDismiss={() => {
        setAnswer(null);
        question.close();
      }}
    >
      {answer && answer !== "deleted" && <Alert>{MESSAGES[answer]}</Alert>}
    </Question>
  );
}
