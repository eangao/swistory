"use client";

import { useId, useState } from "react";
import { Check } from "lucide-react";
import Link from "next/link";
import { MAX_CHARACTERS } from "@swistory/story-engine/contract";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { Input } from "@swistory/ui/components/input";
import { Switch } from "@swistory/ui/components/switch";
import { Spinner } from "@/components/create/spinner";
import type { BookShown } from "@/lib/book-shown";
import {
  approveCoverHint,
  canApproveCover,
  canChangeCover,
  coverLabel,
  lastTryWords,
  newPictureCost,
  seenCover,
  START_WORDS,
} from "@/lib/review-rules";
import { makeNewCover } from "@/server/book-actions";
import { approveCover, drawCover, saveBookTitle } from "@/server/book-edit-actions";
import type { Place, TitleAnswer } from "@/server/cover-title";
import { ApprovePart } from "./approve-part";
import { CostButton } from "./cost-button";
import { CoverPicture } from "./cover-picture";
import { DownloadButton } from "./download-button";
import { BOOK_BUSY, UnreachableLine } from "./messages";
import { SaveChange } from "./save-change";
import { useBook, type BookHold } from "./use-book";
import { useLeaveWarning } from "./use-leave-warning";
import { usePress } from "./use-press";
import { useSend } from "./use-send";

const NOT_SEEN = "You can approve the cover once its picture shows.";
const CHANGED = "This cover changed. Please look again.";

/** Why a new place was not drawn, or null. Without art the choice is saved all the same. */
function placeTrouble(answer: TitleAnswer | null): string | null {
  switch (answer?.status) {
    case undefined:
    case "drawn":
    case "no_art":
      return null;
    case "busy":
      return BOOK_BUSY;
    case "changed":
      return CHANGED;
    case "gone":
      return "This book is already gone.";
    default:
      return START_WORDS.error;
  }
}

/** Where the title sits and whether the reference shows. Each press draws the cover again. */
function usePlace(hold: BookHold) {
  const { id: bookId, cover } = hold.shown.book;
  const { working, answer, send, forget } = useSend<TitleAnswer>(hold.refresh);
  const [pressed, setPressed] = useState<Place>(cover);
  // What was pressed shows until the book that is read says what became of it.
  const { titlePosition, showReference } = working ? pressed : cover;

  return {
    place: { titlePosition, showReference },
    drawing: working,
    trouble: placeTrouble(answer),
    forget,
    choose(change: Partial<Place>) {
      const next = { titlePosition, showReference, ...change };
      if (next.titlePosition === titlePosition && next.showReference === showReference) return;
      setPressed(next);
      void send(() => drawCover({ bookId, place: next }), { status: "error" });
    },
  };
}

/** What is typed in the title box and not saved. Null when nothing is. */
function useTypedTitle(saved: string) {
  const [typed, setTyped] = useState<string | null>(null);
  const [was, setWas] = useState(saved);

  // Typing that is what is saved now, or was saved before, would hide the newer title.
  if (was !== saved) {
    setWas(saved);
    if (typed !== null && (typed.trim() === saved.trim() || typed.trim() === was.trim())) setTyped(null);
  }

  const value = typed ?? saved;
  return {
    value,
    isChanged: value.trim() !== saved.trim(),
    type: (text: string) => setTyped(text === saved ? null : text),
    putBack: () => setTyped(null),
  };
}

const PLACES = [
  { id: "top", name: "Top" },
  { id: "bottom", name: "Bottom" },
] as const;

/** The cover: its picture with the title on it, and what can be changed of it (section 9 of the design). */
export function CoverScreen({ initial }: { initial: BookShown }) {
  const hold = useBook(initial);
  const { shown, refresh } = hold;
  const { id: bookId, kind, state, title: saved } = shown.book;
  const titleId = useId();
  const title = useTypedTitle(saved);
  const { place, drawing, trouble, forget, choose } = usePlace(hold);
  const newCover = usePress(hold, BOOK_BUSY);
  const [savingTitle, setSavingTitle] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  useLeaveWarning(title.isChanged);

  const isHeld = !canChangeCover(shown);
  const isSeen = loadedKey !== null && loadedKey === shown.book.cover.titled?.key;
  // Saving the title draws it too.
  const isDrawing = drawing || savingTitle;
  // A title that is being drawn by itself is also waited for.
  const isOff = isHeld || isDrawing || hold.title === "drawing";
  const failed = lastTryWords(shown, "cover");
  const problem = title.isChanged && !title.value.trim() ? "Write a title for the book" : null;

  return (
    <>
      <UnreachableLine unreachable={hold.unreachable} />
      <Link
        href={`/books/${bookId}`}
        className="inline-flex min-h-swi-touch items-center self-start rounded-swi-chip font-bold text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        Back to pages
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl leading-tight font-bold sm:text-4xl">Book cover</h1>
        <p className="text-lg text-swi-ink-muted">
          The cover picture is drawn without words. We place the title on top, so it is always spelled correctly and
          easy to change.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <CoverPicture hold={hold} isDrawing={isDrawing} onLoaded={setLoadedKey} />
          {failed && <p className="font-bold text-swi-warning-ink">{failed}</p>}
        </div>
        <Card className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
          {/* Always there, so a screen reader hears what is put into it. */}
          <p role="status" className={isHeld ? "font-bold text-swi-ink-muted" : "sr-only"}>
            {isHeld ? BOOK_BUSY : null}
          </p>
          <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={titleId} className="font-bold">
              Title
            </label>
            <Input
              id={titleId}
              value={title.value}
              maxLength={MAX_CHARACTERS.title}
              readOnly={isHeld || drawing}
              aria-invalid={problem ? true : undefined}
              aria-describedby={`${titleId}-problem`}
              onChange={(event) => title.type(event.target.value)}
              className="bg-swi-surface-soft read-only:bg-swi-track"
            />
            {/* Always there, so a screen reader hears what is put into it. */}
            <p id={`${titleId}-problem`} role="status" className={problem ? "text-sm font-bold text-swi-danger" : "sr-only"}>
              {problem}
            </p>
            <SaveChange
              what="title"
              refresh={refresh}
              isChanged={title.isChanged}
              canSave={!problem && !drawing && !isHeld}
              changed={CHANGED}
              save={() => {
                forget();
                return saveBookTitle({ bookId, title: title.value.trim() });
              }}
              busy={BOOK_BUSY}
              onWorking={setSavingTitle}
              onPutBack={title.putBack}
            />
          </div>
          <div role="group" aria-label="Where the title sits" className="flex flex-col gap-2">
            <p className="font-bold">Where the title sits</p>
            <div className="flex flex-wrap gap-2.5">
              {PLACES.map(({ id, name }) => (
                <Button
                  key={id}
                  variant="outline"
                  aria-pressed={place.titlePosition === id}
                  disabled={isOff}
                  focusableWhenDisabled={isOff}
                  onClick={() => choose({ titlePosition: id })}
                  className="group/place flex-1 basis-40 justify-start gap-2 aria-pressed:border-swi-primary aria-pressed:ring-2 aria-pressed:ring-swi-primary data-disabled:opacity-50"
                >
                  {name}
                  <Check aria-hidden="true" className="invisible size-5 group-aria-pressed/place:visible" />
                </Button>
              ))}
            </div>
          </div>
          {kind === "bible" && (
            <label className="flex min-h-swi-touch cursor-pointer items-center gap-3 leading-snug font-bold">
              {/* Read only while off, so it keeps focus. */}
              <Switch
                checked={place.showReference}
                readOnly={isOff}
                aria-disabled={isOff || undefined}
                onCheckedChange={(checked) => choose({ showReference: checked })}
                className="aria-disabled:opacity-50"
              />
              Show the Bible reference on the cover
            </label>
          )}
          {/* Always there, so a screen reader hears what is put into it. */}
          <p role="status" className={drawing ? "flex items-center gap-2 font-bold text-swi-accent-ink" : "sr-only"}>
            {drawing && (
              <>
                <Spinner />
                Putting the title on...
              </>
            )}
          </p>
          {trouble && <Alert>{trouble}</Alert>}
          {newCover.trouble && <Alert>{newCover.trouble}</Alert>}
          <CostButton
            label="New cover picture"
            {...newPictureCost(shown, "cover")}
            variant="outline"
            disabled={isHeld || drawing}
            working={newCover.working}
            onPress={(shownCost) => newCover.press(() => makeNewCover({ bookId, shownCost }))}
          />
          <ApprovePart
            refresh={refresh}
            isApproved={coverLabel(shown) === "Approved"}
            canApprove={canApproveCover(shown, title.isChanged) && !drawing && isSeen}
            hint={approveCoverHint(shown, title.isChanged) ?? (isSeen ? null : NOT_SEEN)}
            label="Approve cover"
            changed={CHANGED}
            approve={() => {
              forget();
              return approveCover({ bookId, seen: seenCover(shown) });
            }}
          />
          <div className="flex flex-col gap-2 border-t-(length:--swi-border-width) border-swi-border pt-4">
            <h2 className="font-bold">Download the cover</h2>
            {state === "approved" ? (
              <div className="flex flex-wrap items-start gap-2.5">
                <DownloadButton bookId={bookId} part={{ part: "cover" }} variant="outline">
                  With title
                </DownloadButton>
                <DownloadButton bookId={bookId} part={{ part: "cover-art" }} variant="outline">
                  Picture only
                </DownloadButton>
              </div>
            ) : (
              <p className="text-swi-ink-muted">You can download the cover once every page is approved.</p>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
