"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Alert } from "@swistory/ui/components/alert";
import { Badge } from "@swistory/ui/components/badge";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import {
  approveHint,
  canApprovePage,
  canChange,
  firstToCheck,
  newPictureCost,
  pageLabel,
  seenPage,
  type PartLabel,
} from "@/lib/review-rules";
import { makeNewPicture, rewriteWords } from "@/server/book-actions";
import { approvePage } from "@/server/book-edit-actions";
import { ApprovePart } from "./approve-part";
import { CostButton } from "./cost-button";
import { notesOf, NOTES_ID } from "./page-notes";
import { PagePicture } from "./page-picture";
import { PageWords } from "./page-words";
import { TapLabel } from "./tap-label";
import type { BookHold } from "./use-book";
import type { KeptChanges } from "./use-kept-changes";
import { usePress } from "./use-press";

const NOT_SEEN = "You can approve this page once its picture shows.";

const TONES: Record<PartLabel, ComponentProps<typeof Badge>["tone"]> = {
  Approved: "success",
  "To check": "accent",
  "Being made": "neutral",
  "Could not be made": "warning",
};

/** One page to check. Given a key by its page, so that what was said of one is not said of the next. */
export function PagePanel({
  hold,
  pageNumber,
  kept,
  lookOnly,
  takesFocus,
  onNext,
}: {
  hold: BookHold;
  pageNumber: number;
  kept: KeptChanges;
  lookOnly: boolean;
  /** It was opened by a button that is gone now, so focus comes to its heading. */
  takesFocus: boolean;
  onNext: (pageNumber: number) => void;
}) {
  const { shown, refresh } = hold;
  const { id: bookId, pages } = shown.book;
  const page = pages[pageNumber - 1]!;
  const picture = usePress(hold);
  const words = usePress(hold);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const isRewriteOpen = shown.parts.pages[pageNumber - 1]?.open === "page_words";
  const [isSavedSince, setIsSavedSince] = useState(false);
  if (isSavedSince && isRewriteOpen) setIsSavedSince(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (takesFocus) heading.current?.focus();
  }, [takesFocus]);

  const isSeen = loadedKey !== null && loadedKey === page.picture?.key;
  const hasNotes = Boolean(notesOf(shown.book, pageNumber)?.length);
  const label = pageLabel(shown, pageNumber);
  const unsaved = kept.isPageUnsaved(page.id);
  const canStart = !lookOnly && canChange(shown, pageNumber);
  const next = firstToCheck(shown, pageNumber);

  return (
    <Card as="section" aria-label={`Page ${pageNumber}`} className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          ref={heading}
          tabIndex={-1}
          className="scroll-mt-4 rounded-swi-chip font-display text-2xl font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          {`Page ${pageNumber}`}
        </h2>
        <Badge tone={TONES[label]}>{label}</Badge>
      </div>
      <PagePicture hold={hold} pageNumber={pageNumber} onLoaded={setLoadedKey} />
      <PageWords
        hold={hold}
        pageNumber={pageNumber}
        kept={kept}
        lookOnly={lookOnly}
        isRewriting={words.working || isRewriteOpen}
        isSavedSince={isSavedSince}
        onSaved={() => setIsSavedSince(true)}
      />
      <TapLabel hold={hold} pageNumber={pageNumber} kept={kept} lookOnly={lookOnly} />
      {picture.trouble && <Alert>{picture.trouble}</Alert>}
      {words.trouble && <Alert>{words.trouble}</Alert>}
      <div className="flex flex-wrap items-start gap-2.5">
        <CostButton
          label="New picture"
          {...newPictureCost(shown, pageNumber)}
          variant="outline"
          disabled={!canStart}
          working={picture.working}
          onPress={(shownCost) => picture.press(() => makeNewPicture({ bookId, pageNumber, shownCost }))}
        />
        <CostButton
          label="Rewrite words"
          free={false}
          cost={shown.costs["cost:rewrite"]}
          variant="outline"
          disabled={!canStart || unsaved}
          working={words.working}
          onPress={async (shownCost) => {
            const answer = await words.press(() => rewriteWords({ bookId, pageNumber, shownCost }));
            // A refused press charged nothing, so an older failure stays as it was.
            if (answer?.status === "started") setIsSavedSince(false);
          }}
        />
      </div>
      {hasNotes && (
        // Beside the page on a wide screen, and after it on a narrow one.
        <a
          href={`#${NOTES_ID}`}
          className="inline-flex min-h-swi-touch items-center self-start rounded-swi-chip font-bold text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid lg:hidden"
        >
          See what was added to the Bible passage, below.
        </a>
      )}
      <ApprovePart
        refresh={refresh}
        isApproved={label === "Approved"}
        canApprove={canApprovePage(shown, pageNumber, unsaved) && isSeen}
        hint={approveHint(shown, pageNumber, unsaved) ?? (isSeen ? null : NOT_SEEN)}
        label="Approve this page"
        changed="This page changed. Please look again."
        approve={() => approvePage({ bookId, pageId: page.id, seen: seenPage(page) })}
      >
        {next !== null && (
          <Button variant="outline" onClick={() => onNext(next)}>
            Next page to check
          </Button>
        )}
      </ApprovePart>
    </Card>
  );
}
