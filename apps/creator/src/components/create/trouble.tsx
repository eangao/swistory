import type { ReactNode } from "react";
import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@swistory/ui/components/alert";

export const NO_PASSAGE = {
  not_found: "We could not find a Bible passage for this idea. Try saying it another way.",
  too_long: "That passage is too long for one book. Try one part of it.",
};
export const NO_PRICE = "Prices are not set up yet";
export const WENT_WRONG = "Something went wrong. Try again.";

/** What can stop a draft from being saved or started, in the same words for both. */
export type TroubleKind =
  | "started"
  | "gone"
  | "no_passage"
  | "changed"
  | "no_price"
  | "not_switched_on"
  | "not_enough_credits"
  | "error";

function PlaceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href as Route}
      className="inline-flex min-h-swi-touch items-center rounded-swi-chip text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
    >
      {children}
    </Link>
  );
}

function words(kind: TroubleKind, bookId: string | null): ReactNode {
  const myBooks = <PlaceLink href="/books">My books</PlaceLink>;
  switch (kind) {
    case "started":
      return (
        <>
          This book has already been started. {bookId && <PlaceLink href={`/books/${bookId}`}>Open the book</PlaceLink>}
        </>
      );
    case "gone":
      return <>This draft is gone. {myBooks}</>;
    case "changed":
      return <>This draft was changed somewhere else. Open it again from {myBooks}.</>;
    case "no_passage":
      return NO_PASSAGE.not_found;
    case "no_price":
      return NO_PRICE;
    case "not_switched_on":
      return "Making books is not switched on here yet.";
    case "not_enough_credits":
      return "You do not have enough picture credits.";
    case "error":
      return WENT_WRONG;
  }
}

export function Trouble({ kind, bookId }: { kind: TroubleKind; bookId: string | null }) {
  return <Alert>{words(kind, bookId)}</Alert>;
}
