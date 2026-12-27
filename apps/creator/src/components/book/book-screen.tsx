"use client";

import { screenOf, type BookShown } from "@/lib/book-shown";
import { MakingScreen } from "./making-screen";
import { UnreachableLine } from "./messages";
import { useBook } from "./use-book";

/** `/books/<id>`: the making screen or review, whichever the book needs now. */
export function BookScreen({ initial, check }: { initial: BookShown; check: boolean }) {
  const hold = useBook(initial);

  return (
    <>
      <UnreachableLine unreachable={hold.unreachable} />
      {screenOf(hold.shown, { check }) === "making" ? (
        <MakingScreen hold={hold} />
      ) : (
        <>
          <h1 className="font-display text-4xl leading-tight font-bold wrap-anywhere">{hold.shown.book.title}</h1>
          <p className="text-lg text-swi-ink-muted">This part of swiStories is being built.</p>
        </>
      )}
    </>
  );
}
