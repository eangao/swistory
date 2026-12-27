"use client";

import { useRef, useState } from "react";
import { Badge } from "@swistory/ui/components/badge";
import { ageLabel, KIND_LABELS } from "@/lib/labels";
import { firstToCheck } from "@/lib/review-rules";
import { LastPage } from "./last-page";
import { PageList, type Place } from "./page-list";
import { PageNotes } from "./page-notes";
import { PagePanel } from "./page-panel";
import { ReviewMessages } from "./review-messages";
import { SidePanel } from "./side-panel";
import type { BookHold } from "./use-book";
import { useKeptChanges } from "./use-kept-changes";

/**
 * Every page of a book, to check, change, and approve (section 7 of the design). `lookOnly`: the rest
 * is still being made, so a page can be looked at and approved, and nothing can be changed.
 */
export function ReviewScreen({ hold, lookOnly }: { hold: BookHold; lookOnly: boolean }) {
  const { shown } = hold;
  const { book } = shown;
  const kept = useKeptChanges(book);
  const heading = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState<{ place: Place; byNext: boolean }>(() => ({
    place: firstToCheck(shown) ?? 1,
    byNext: false,
  }));
  const { place, byNext } = open;
  const about = book.kind === "bible" ? book.scriptureRef : book.value;

  return (
    <>
      <div className="flex flex-col gap-3">
        <h1
          ref={heading}
          tabIndex={-1}
          className="rounded-swi-chip font-display text-3xl leading-tight font-bold wrap-anywhere outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid sm:text-4xl"
        >
          {book.title}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone="accent" className="wrap-anywhere">
            {[KIND_LABELS[book.kind], about].filter(Boolean).join(" · ")}
          </Badge>
          <Badge>{ageLabel(book.ageBand)}</Badge>
        </div>
        <p className="text-lg text-swi-ink-muted">
          Check every page before a child reads it. You can change the words or ask for a new picture.
        </p>
      </div>
      <ReviewMessages hold={hold} lookOnly={lookOnly} focusAfter={heading} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[12rem_minmax(0,1fr)_17rem] lg:items-start">
        <PageList
          shown={shown}
          lookOnly={lookOnly}
          place={place}
          onPick={(picked) => setOpen({ place: picked, byNext: false })}
        />
        {place === "last" ? (
          <LastPage hold={hold} kept={kept} lookOnly={lookOnly} />
        ) : (
          <PagePanel
            key={place}
            hold={hold}
            pageNumber={place}
            kept={kept}
            lookOnly={lookOnly}
            takesFocus={byNext}
            onNext={(next) => setOpen({ place: next, byNext: true })}
          />
        )}
        <aside className="flex min-w-0 flex-col gap-5">
          <PageNotes book={book} pageNumber={place === "last" ? null : place} />
          <SidePanel hold={hold} unsaved={kept.isUnsaved} lookOnly={lookOnly} />
        </aside>
      </div>
    </>
  );
}
