"use client";

import Link from "next/link";
import { Badge } from "@swistory/ui/components/badge";
import { Button, buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import type { BookShown } from "@/lib/book-shown";
import { ageLabel } from "@/lib/labels";
import { progressOf } from "@/lib/review-rules";
import { CoverPicture } from "./cover-picture";
import { DeleteBook } from "./delete-book";
import { DownloadButton } from "./download-button";
import { UnreachableLine } from "./messages";
import { ShownPicture } from "./page-picture";
import { useBook, type BookHold } from "./use-book";

/** Every file of an approved book. They are free. */
function Downloads({ hold }: { hold: BookHold }) {
  const { id: bookId, pages } = hold.shown.book;

  return (
    <>
      <div className="flex flex-col items-start gap-1.5">
        <DownloadButton bookId={bookId} part={{ part: "book" }} size="lg">
          Download the whole book (PDF)
        </DownloadButton>
        <p className="text-swi-ink-muted">Cover, every page, and the end page.</p>
      </div>
      <div className="flex flex-wrap items-start gap-2.5">
        <DownloadButton bookId={bookId} part={{ part: "cover" }} variant="outline" size="sm">
          Cover with title
        </DownloadButton>
        <DownloadButton bookId={bookId} part={{ part: "cover-art" }} variant="outline" size="sm">
          Cover without title
        </DownloadButton>
      </div>
      <ul aria-label="Page pictures" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {pages.map(({ id, pageNumber, picture }) => (
          <li key={id} className="flex min-w-0 flex-col items-start gap-2">
            <ShownPicture
              file={picture}
              alt={`The picture on page ${pageNumber}`}
              coming={null}
              missing="This picture could not be made."
              onPictureError={hold.onPictureError}
              className="w-full"
            />
            <p className="text-sm font-bold">Page {pageNumber}</p>
            <DownloadButton bookId={bookId} part={{ part: "page", page: pageNumber }} variant="outline" size="sm">
              Download<span className="sr-only"> page {pageNumber}</span>
            </DownloadButton>
          </li>
        ))}
      </ul>
    </>
  );
}

/** A made book, to read, take away as files, or delete (section 10 of the design). */
export function ShareScreen({ initial }: { initial: BookShown }) {
  const hold = useBook(initial);
  const { id: bookId, state, title, kind, scriptureRef, value, ageBand } = hold.shown.book;
  const isApproved = state === "approved";
  const about = kind === "bible" ? scriptureRef : value;
  const { approved, of } = progressOf(hold.shown);

  return (
    <>
      <UnreachableLine unreachable={hold.unreachable} />
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <Card className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
          <CoverPicture hold={hold} />
          <h1 className="font-display text-3xl leading-tight font-bold wrap-anywhere">{title}</h1>
          <div className="flex flex-wrap gap-2">
            {about && (
              <Badge tone="accent" className="wrap-anywhere">
                {about}
              </Badge>
            )}
            <Badge>{ageLabel(ageBand)}</Badge>
            <Badge tone={isApproved ? "success" : "warning"}>
              {isApproved ? "All pages approved" : `${approved} of ${of} approved`}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {isApproved ? (
              <Link href={`/books/${bookId}/read`} className={buttonVariants()}>
                Read the book
              </Link>
            ) : (
              <Button disabled>Read the book</Button>
            )}
            <Link href={`/books/${bookId}`} className={buttonVariants({ variant: "outline" })}>
              Edit pages
            </Link>
          </div>
        </Card>
        <Card className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
          <h2 className="font-display text-2xl font-bold">Download</h2>
          {isApproved ? (
            <Downloads hold={hold} />
          ) : (
            <p className="text-swi-ink-muted">You can download your book once every page and the cover are approved.</p>
          )}
        </Card>
      </div>
      <div className="self-start">
        <DeleteBook bookId={bookId} title={title} onRefused={hold.refresh} />
      </div>
    </>
  );
}
