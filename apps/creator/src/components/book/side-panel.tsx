"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { Button, buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";
import { progressOf } from "@/lib/review-rules";
import { ApproveAll } from "./approve-all";
import type { BookHold } from "./use-book";

/** The characters, and how much of the book is approved. */
export function SidePanel({ hold, unsaved, lookOnly }: { hold: BookHold; unsaved: boolean; lookOnly: boolean }) {
  return (
    <>
      <Characters hold={hold} lookOnly={lookOnly} />
      <Progress hold={hold} unsaved={unsaved} />
    </>
  );
}

const HEADING = "font-display text-xl font-bold";

function Characters({ hold: { shown, onPictureError }, lookOnly }: { hold: BookHold; lookOnly: boolean }) {
  const { id, characters } = shown.book;

  return (
    <Card as="section" aria-label="Characters" className="flex min-w-0 flex-col gap-3 p-4 sm:p-5">
      <h2 className={HEADING}>Characters</h2>
      <p className="text-sm text-swi-ink-muted">These stay the same on every page</p>
      <ul className="flex flex-col gap-3">
        {characters.map((character) => (
          <li key={character.id} className="flex min-w-0 items-start gap-3">
            {character.reference ? (
              // No alt: the name stands beside it. Unoptimized: the address is short lived, or already the file.
              <Image
                key={character.reference.key}
                src={character.reference.url}
                alt=""
                width={56}
                height={56}
                unoptimized
                onError={() => onPictureError(character.reference!.key)}
                className="size-14 shrink-0 rounded-swi-tile object-cover"
              />
            ) : (
              <span aria-hidden="true" className="size-14 shrink-0 rounded-swi-tile bg-swi-track" />
            )}
            <div className="min-w-0 wrap-anywhere">
              <p className="font-bold">{character.name}</p>
              <p className="line-clamp-4 text-sm text-swi-ink-muted">{character.description}</p>
            </div>
          </li>
        ))}
      </ul>
      {lookOnly ? (
        <Button variant="outline" disabled>
          Edit characters
        </Button>
      ) : (
        <Link href={`/books/${id}/characters` as Route} className={cn(buttonVariants({ variant: "outline" }))}>
          Edit characters
        </Link>
      )}
    </Card>
  );
}

function Progress({ hold, unsaved }: { hold: BookHold; unsaved: boolean }) {
  const { approved, of } = progressOf(hold.shown);

  return (
    <Card as="section" aria-label="Progress" className="flex min-w-0 flex-col gap-3 p-4 sm:p-5">
      <p className="font-bold">{`${approved} of ${of} approved`}</p>
      <div
        role="progressbar"
        aria-label="How much is approved"
        aria-valuemin={0}
        aria-valuemax={of}
        aria-valuenow={approved}
        className="h-3 overflow-hidden rounded-swi-pill bg-swi-track"
      >
        <div className="h-full rounded-swi-pill bg-swi-success" style={{ width: `${(100 * approved) / of}%` }} />
      </div>
      <ApproveAll hold={hold} unsaved={unsaved} />
    </Card>
  );
}
