"use client";

import type { ReactNode, RefObject } from "react";
import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@swistory/ui/components/alert";
import { charactersEndingOf } from "@/lib/making-words";
import { needsVoices } from "@/lib/review-rules";
import type { BookCost } from "@/server/book-costs";
import type { ShownCost } from "@/server/book-work";
import { continueBook, drawMissingPictures, makeVoices } from "@/server/book-actions";
import { CostButton } from "./cost-button";
import type { PressAnswer } from "./messages";
import type { BookHold } from "./use-book";
import { useFocusAfter } from "./use-focus-after";
import { usePress } from "./use-press";

type Start = {
  label: string;
  free: boolean;
  cost: BookCost | null;
  call: (shownCost: ShownCost) => Promise<PressAnswer>;
};

/** What the review screen says over the pages, each with at most one button. */
export function ReviewMessages({
  hold,
  lookOnly,
  focusAfter,
}: {
  hold: BookHold;
  lookOnly: boolean;
  /** Focus goes there from a button that has done its work. */
  focusAfter: RefObject<HTMLElement | null>;
}) {
  const { shown } = hold;
  const { id: bookId, state } = shown.book;
  const ending = charactersEndingOf(shown);
  const isMissing = shown.making?.next?.action === "missing_pictures";
  const shared = { hold, focusAfter };

  return (
    <>
      <Message
        {...shared}
        words={lookOnly && "You can look and approve now. Changes wait until the book is made."}
        more={
          <Link
            href={`/books/${bookId}` as Route}
            className="inline-flex min-h-swi-touch items-center rounded-swi-chip font-bold text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
          >
            See how it is coming along
          </Link>
        }
      />
      <Message
        {...shared}
        words={
          ending && (
            <>
              <p>{ending.message}</p>
              {ending.reason && <p>{ending.reason}</p>}
            </>
          )
        }
        start={ending?.next && { ...ending.next, call: (shownCost) => continueBook({ bookId, shownCost }) }}
      />
      <Message
        {...shared}
        words={!lookOnly && state === "approved" && "This book is approved. Changing it means checking it again."}
      />
      <Message
        {...shared}
        words={isMissing && "Some pictures could not be made."}
        start={{
          label: "Draw the missing pictures",
          free: true,
          cost: null,
          call: () => drawMissingPictures({ bookId }),
        }}
      />
      <Message
        {...shared}
        words={needsVoices(shown) && "Some pages have no read-aloud voice yet."}
        start={{ label: "Make the voices", free: true, cost: null, call: () => makeVoices({ bookId }) }}
      />
    </>
  );
}

function Message({
  hold,
  words,
  start,
  more,
  focusAfter,
}: {
  hold: BookHold;
  words: ReactNode;
  start?: Start | null;
  more?: ReactNode;
  focusAfter: RefObject<HTMLElement | null>;
}) {
  return (
    <div className={words ? "flex flex-col gap-3" : "contents"}>
      {/* Always there, so a screen reader hears what is put into it. */}
      <div role="status" className={words ? undefined : "sr-only"}>
        {words && (
          <Alert role={undefined} tone="notice">
            {words}
          </Alert>
        )}
      </div>
      {words && more}
      {words && start && <StartButton hold={hold} start={start} focusAfter={focusAfter} />}
    </div>
  );
}

function StartButton({
  hold,
  start: { label, free, cost, call },
  focusAfter,
}: {
  hold: BookHold;
  start: Start;
  focusAfter: RefObject<HTMLElement | null>;
}) {
  const part = useFocusAfter(focusAfter);
  const { working, trouble, press } = usePress(hold);

  return (
    <div ref={part} className="flex flex-col gap-3">
      {trouble && <Alert>{trouble}</Alert>}
      <CostButton
        label={label}
        free={free}
        cost={cost}
        working={working}
        onPress={(shownCost) => press(() => call(shownCost))}
      />
    </div>
  );
}
