"use client";

import { useEffect, useRef } from "react";
import { Check, CircleDashed, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@swistory/ui/lib/utils";
import type { BookShown } from "@/lib/book-shown";
import { coverLabel, pageLabel, type PartLabel } from "@/lib/review-rules";

/** A page's number, or the last page. */
export type Place = number | "last";

const LOOKS: Record<PartLabel, { Mark: LucideIcon; look: string }> = {
  Approved: { Mark: Check, look: "text-swi-success" },
  "To check": { Mark: CircleDashed, look: "text-swi-warning-ink" },
  "Being made": { Mark: Clock, look: "text-swi-ink-muted" },
  "Could not be made": { Mark: TriangleAlert, look: "text-swi-danger" },
};

const ITEM =
  "inline-flex min-h-swi-touch min-w-swi-touch items-center justify-center gap-1.5 rounded-swi-tile border-(length:--swi-border-width) border-swi-border bg-swi-surface px-3 font-bold outline-none lg:w-full lg:justify-between lg:py-2";
const PRESSED =
  "hover:bg-swi-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid aria-[current=page]:border-swi-primary aria-[current=page]:ring-2 aria-[current=page]:ring-swi-primary";

/** The name in full for a screen reader and a wide screen, and short on a phone. */
function Words({ name, short, label }: { name: string; short: string; label?: PartLabel }) {
  const { Mark, look } = label ? LOOKS[label] : {};
  return (
    <>
      <span className="sr-only">{label ? `${name}, ${label}` : name}</span>
      <span aria-hidden="true" className="lg:hidden">
        {short}
      </span>
      <span aria-hidden="true" className="hidden whitespace-nowrap lg:inline">
        {name}
      </span>
      {label && Mark && (
        <span aria-hidden="true" className={cn("flex min-w-0 items-center gap-1 text-right text-sm leading-tight", look)}>
          <Mark className="size-4 shrink-0" />
          <span className="hidden lg:inline">{label}</span>
        </span>
      )}
    </>
  );
}

/** Cover, each page, and the last one: a row that scrolls by itself on a phone, a column on a wide screen. */
export function PageList({
  shown,
  lookOnly,
  place,
  onPick,
}: {
  shown: BookShown;
  lookOnly: boolean;
  place: Place;
  onPick: (place: Place) => void;
}) {
  const row = useRef<HTMLUListElement>(null);

  // Only the row moves. scrollIntoView would move the page too.
  useEffect(() => {
    const list = row.current;
    const item = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && item) list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [place]);

  const cover = <Words name="Cover" short="Cover" label={coverLabel(shown)} />;
  const choice = (to: Place, name: string, short: string, label?: PartLabel) => (
    <li key={to} className="shrink-0">
      <button
        type="button"
        aria-current={place === to ? "page" : undefined}
        onClick={() => onPick(to)}
        className={cn(ITEM, PRESSED)}
      >
        <Words name={name} short={short} label={label} />
      </button>
    </li>
  );

  return (
    <nav aria-label="Pages" className="min-w-0">
      {/* The space round it keeps outlines whole where the row is cut off. */}
      <ul ref={row} className="relative -m-1 flex gap-2 overflow-x-auto p-1 lg:flex-col lg:overflow-visible">
        <li className="shrink-0">
          {lookOnly ? (
            // The cover's own screen opens only for a book that is made.
            <span className={ITEM}>{cover}</span>
          ) : (
            <Link href={`/books/${shown.book.id}/cover` as Route} className={cn(ITEM, PRESSED)}>
              {cover}
            </Link>
          )}
        </li>
        {shown.book.pages.map(({ pageNumber }) =>
          choice(pageNumber, `Page ${pageNumber}`, `${pageNumber}`, pageLabel(shown, pageNumber)),
        )}
        {choice("last", "Last page", "Last")}
      </ul>
    </nav>
  );
}
