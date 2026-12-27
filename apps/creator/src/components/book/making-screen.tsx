"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { PICTURE_STYLES } from "@swistory/shared/db/values";
import type { Making, PictureView } from "@swistory/story-engine/stages";
import { Alert } from "@swistory/ui/components/alert";
import { Button, buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";
import { canCheckEarly, isBeingMade, type BookShown } from "@/lib/book-shown";
import {
  cancelQuestion,
  endingOf,
  LEAVE_LINE,
  stepsOf,
  tileWords,
  type Ending,
  type MakingStep,
} from "@/lib/making-words";
import { continueBook, stopMaking } from "@/server/book-actions";
import { CostButton } from "./cost-button";
import { DeleteBook } from "./delete-book";
import { Question, useQuestion } from "./question";
import type { BookHold } from "./use-book";
import { usePress } from "./use-press";

/** A book being made, or one that stopped or failed (section 6 of the design). */
export function MakingScreen({ hold }: { hold: BookHold }) {
  const { shown } = hold;
  const { making } = shown;
  const ending = endingOf(shown);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="rounded-swi-chip font-display text-4xl leading-tight font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          {making?.kind === "characters" ? "Drawing your pictures again" : "Making your story book"}
        </h1>
        <p className="text-lg text-swi-ink-muted wrap-anywhere">{aboutOf(shown)}</p>
      </div>

      {/* Always there, so a screen reader hears what is put into it. */}
      <div role="status" className={ending ? undefined : "sr-only"}>
        {ending && (
          <Alert role={undefined} tone={making?.status === "stopped" ? "notice" : "danger"}>
            <p>{ending.message}</p>
            {ending.reason && <p>{ending.reason}</p>}
          </Alert>
        )}
      </div>
      {ending && <WhatNext hold={hold} ending={ending} focusAfter={heading} />}

      {making && (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <Card as="section" aria-label="Progress" className="flex min-w-0 flex-col gap-4 lg:w-90 lg:shrink-0">
            <Steps making={making} />
            {isBeingMade(shown) && <p className="text-swi-ink-muted">{LEAVE_LINE}</p>}
            {canCheckEarly(shown) && (
              <Link
                href={`/books/${shown.book.id}?check=1` as Route}
                className={cn(buttonVariants({ size: "lg" }), "py-2 text-center leading-tight whitespace-normal")}
              >
                Check the pages that are ready
              </Link>
            )}
            {making.cancel.allowed && (
              <Cancel hold={hold} creditsBack={making.cancel.creditsBack} focusAfter={heading} />
            )}
          </Card>
          <ul aria-label="Pictures" className="grid min-w-0 flex-1 grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Cover" view={making.cover} onPictureError={hold.onPictureError} />
            {making.pages.map((page) => (
              <Tile
                key={page.pageNumber}
                label={`Page ${page.pageNumber}`}
                view={page}
                onPictureError={hold.onPictureError}
              />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** The title once it is written, the reference or the value, and the style. */
function aboutOf({ book }: BookShown): string {
  const style = PICTURE_STYLES.find(({ id }) => id === book.styleId)?.name;
  const about = book.kind === "bible" ? book.scriptureRef : book.value;
  return [book.title || "Your story book", about, style].filter(Boolean).join(" · ");
}

const STEP_LOOK: Record<MakingStep["state"], string> = {
  waiting: "text-swi-ink-muted",
  making: "text-swi-accent-ink",
  done: "text-swi-success",
  done_with_gaps: "text-swi-warning-ink",
};

function Steps({ making }: { making: Making }) {
  const counts = Object.values(making.steps).flatMap((step) => step ?? []);
  const done = counts.reduce((sum, step) => sum + step.done, 0);
  const of = counts.reduce((sum, step) => sum + step.of, 0);

  return (
    <>
      <ul aria-label="What is done" className="flex flex-col">
        {stepsOf(making).map(({ name, state, words }) => (
          <li
            key={name}
            className="flex flex-wrap justify-between gap-x-3 border-b-(length:--swi-border-width) border-swi-track py-3 text-lg font-bold"
          >
            <span>{name}</span>
            <span className={STEP_LOOK[state]}>{words}</span>
          </li>
        ))}
      </ul>
      <div
        role="progressbar"
        aria-label="How much is made"
        aria-valuemin={0}
        aria-valuemax={of}
        aria-valuenow={done}
        className="h-3 overflow-hidden rounded-swi-pill bg-swi-track"
      >
        <div className="h-full rounded-swi-pill bg-swi-primary" style={{ width: `${of ? (100 * done) / of : 0}%` }} />
      </div>
    </>
  );
}

const TILE_LOOK: Record<PictureView["state"], string> = {
  waiting: "text-swi-ink-muted",
  drawing: "text-swi-accent-ink",
  ready: "text-swi-success",
  failed: "text-swi-warning-ink",
};

function Tile({
  label,
  view: { state, picture },
  onPictureError,
}: {
  label: string;
  view: PictureView;
  onPictureError: (key: string) => void;
}) {
  return (
    <Card as="li" className="flex min-w-0 flex-col gap-2 p-2.5 text-sm font-bold">
      {picture ? (
        // Unoptimized: the address is short lived, or already the file.
        <Image
          key={picture.key}
          src={picture.url}
          alt={label}
          width={1024}
          height={768}
          unoptimized
          onError={() => onPictureError(picture.key)}
          className="aspect-4/3 h-auto w-full rounded-swi-tile object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "flex aspect-4/3 items-center justify-center rounded-swi-tile text-swi-accent-ink",
            state === "drawing" ? "bg-swi-accent-soft" : "bg-swi-track",
          )}
        >
          {state === "drawing" && <Spinner />}
        </span>
      )}
      <span className="flex flex-wrap justify-between gap-x-1.5">
        <span>{label}</span>
        <span className={TILE_LOOK[state]}>{tileWords(state)}</span>
      </span>
    </Card>
  );
}

type Part = { hold: BookHold; focusAfter: RefObject<HTMLElement | null> };

/**
 * For a part that goes once its button has done its work: focus inside it moves on to what stays.
 * Focus that is elsewhere is left there.
 */
function useFocusAfter(next: RefObject<HTMLElement | null>): RefObject<HTMLDivElement | null> {
  const part = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = part.current;
    const after = next.current;
    // Runs while the part is still on the page.
    return () => {
      if (element?.contains(document.activeElement)) after?.focus();
    };
  }, [next]);
  return part;
}

function Cancel({ hold, creditsBack, focusAfter }: Part & { creditsBack: boolean }) {
  const part = useFocusAfter(focusAfter);
  const question = useQuestion();

  return (
    <div ref={part} className="flex flex-col items-start">
      {question.isOpen ? (
        <CancelQuestion hold={hold} creditsBack={creditsBack} onDismiss={question.close} />
      ) : (
        <Button variant="outline" {...question.opener}>
          Cancel
        </Button>
      )}
    </div>
  );
}

/** By itself, so that asking again starts with nothing said. */
function CancelQuestion({
  hold,
  creditsBack,
  onDismiss,
}: {
  hold: BookHold;
  creditsBack: boolean;
  onDismiss: () => void;
}) {
  const { working, trouble, press } = usePress(hold);

  return (
    <Question
      words={cancelQuestion(creditsBack)}
      confirm="Stop making it"
      dismiss="Keep going"
      danger
      working={working}
      onConfirm={() => press(() => stopMaking({ bookId: hold.shown.book.id }))}
      onDismiss={onDismiss}
    >
      {trouble && <Alert>{trouble}</Alert>}
    </Question>
  );
}

function WhatNext({ hold, ending: { next }, focusAfter }: Part & { ending: Ending }) {
  const part = useFocusAfter(focusAfter);
  const { working, trouble, press } = usePress(hold);
  const { id: bookId, title } = hold.shown.book;

  return (
    <div ref={part} className="flex flex-col gap-3">
      {trouble && <Alert>{trouble}</Alert>}
      <div className="flex flex-wrap items-start gap-3">
        {next ? (
          <CostButton
            label={next.label}
            free={next.free}
            cost={next.cost}
            working={working}
            onPress={(shownCost) => press(() => continueBook({ bookId, shownCost }))}
          />
        ) : (
          <Link href="/create" className={buttonVariants()}>
            Make a new story
          </Link>
        )}
        <DeleteBook bookId={bookId} title={title} />
      </div>
    </div>
  );
}
