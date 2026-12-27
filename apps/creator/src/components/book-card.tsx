import type { ComponentProps } from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import type { BookCard } from "@swistory/story-engine/store";
import { Badge } from "@swistory/ui/components/badge";
import { buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";
import { DeleteDraft } from "@/components/delete-draft";
import { firstWords } from "@/lib/first-words";
import { ageLabel, KIND_LABELS } from "@/lib/labels";

type State = {
  badge: string;
  tone: ComponentProps<typeof Badge>["tone"];
  button: string;
  href: Route;
};

/** The state badge and the one button, by what the book is waiting for. */
function stateOf({ id, state, pageCount, approvedPages }: BookCard, stopped: boolean): State {
  // A stopped book is kept as `failed`, but nothing went wrong with it.
  if (state === "failed" && stopped) {
    return { badge: "Stopped", tone: "warning", button: "Carry on", href: `/books/${id}` as Route };
  }
  switch (state) {
    case "draft":
      return { badge: "Draft idea", tone: "accent", button: "Keep writing", href: `/create?book=${id}` as Route };
    case "making":
      return { badge: "Being made", tone: "neutral", button: "See progress", href: `/books/${id}` as Route };
    case "failed":
      return { badge: "Could not be made", tone: "warning", button: "Try again", href: `/books/${id}` as Route };
    case "in_review":
      return {
        badge: `${pageCount - approvedPages} of ${pageCount} to check`,
        tone: "accent",
        button: "Keep checking",
        href: `/books/${id}` as Route,
      };
    case "approved":
      return { badge: "Ready", tone: "success", button: "Read", href: `/books/${id}/read` as Route };
  }
}

type TileProps = {
  book: BookCard;
  coverUrl: string | null;
  /** Its last job was stopped by the grown-up. */
  stopped?: boolean;
};

export function BookCardTile({ book, coverUrl, stopped = false }: TileProps) {
  const { badge, tone, button, href } = stateOf(book, stopped);
  const draft = book.state === "draft";
  // A draft has no title until its story is written, so its idea names it.
  const title = draft ? firstWords(book.idea, 80) : book.title || "Untitled story";

  return (
    <Card as="li" className="flex min-w-0 flex-col gap-2.5 p-3.5">
      {coverUrl ? (
        // No alt: the title stands under it. Unoptimized: the address is short lived, or already the file.
        <Image
          src={coverUrl}
          alt=""
          width={book.cover.art?.width ?? 1024}
          height={book.cover.art?.height ?? 768}
          unoptimized
          className="aspect-4/3 h-auto w-full rounded-swi-tile object-cover"
        />
      ) : (
        <span aria-hidden="true" className="block aspect-4/3 rounded-swi-tile bg-swi-track" />
      )}
      <h2 className="text-lg leading-tight font-bold wrap-anywhere">{title}</h2>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{KIND_LABELS[book.kind]}</Badge>
        <Badge>{ageLabel(book.ageBand)}</Badge>
        <Badge tone={tone}>{badge}</Badge>
      </div>
      <Link href={href} className={cn(buttonVariants({ variant: "outline" }), "mt-auto")}>
        {button}
        <span className="sr-only">: {title}</span>
      </Link>
      {draft && <DeleteDraft bookId={book.id} words={title} />}
    </Card>
  );
}
