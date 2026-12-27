"use client";

import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { isPictureComing } from "@/lib/review-rules";
import { ShownPicture } from "./page-picture";
import type { BookHold } from "./use-book";

/** The cover as it will be read: with its title on it, never the picture without. */
export function CoverPicture({
  hold,
  isDrawing,
  onLoaded,
  className,
}: {
  hold: BookHold;
  /** The screen is having the title drawn: no second try then. */
  isDrawing?: boolean;
  /** Told the key of the picture once it can be seen. Must be the same function at every draw. */
  onLoaded?: (key: string) => void;
  className?: string;
}) {
  const { shown, title, onPictureError } = hold;
  const { cover, title: name } = shown.book;
  const isTitleMissing = cover.titled === null && cover.artState === "ready" && title !== "failed";

  let coming: string | null = null;
  if (isPictureComing(shown, "cover")) coming = "Drawing a new cover picture...";
  else if (isTitleMissing) coming = "Putting the title on...";

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ShownPicture
        file={cover.titled}
        alt={`The cover of ${name}`}
        coming={coming}
        missing={cover.artState === "ready" ? "The title is not on the cover yet." : "The cover picture could not be made."}
        onPictureError={onPictureError}
        onLoaded={onLoaded}
        className={className}
      />
      <TitleTrouble hold={hold} isDrawing={isDrawing} />
    </div>
  );
}

/** The title could not be drawn on the cover, and nothing can be approved without it. */
export function TitleTrouble({ hold: { title, drawTitle }, isDrawing }: { hold: BookHold; isDrawing?: boolean }) {
  if (title !== "failed") return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Alert>The title could not be put on the cover.</Alert>
      <Button size="sm" variant="outline" disabled={isDrawing} onClick={drawTitle}>
        Try again
      </Button>
    </div>
  );
}
