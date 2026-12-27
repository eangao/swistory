"use client";

import Image from "next/image";
import type { FileView } from "@swistory/story-engine/contract";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";
import { isPictureComing, lastTryWords } from "@/lib/review-rules";
import type { BookHold } from "./use-book";

/** A picture of a book. While a new one is made a soft cover lies over the old one, which stays until then. */
export function ShownPicture({
  file,
  alt,
  coming,
  missing,
  onPictureError,
  className,
}: {
  file: FileView | null;
  alt: string;
  /** Said on the soft cover. Null when no new picture is on its way. */
  coming: string | null;
  /** Said in the place of a picture that is not there, and not on its way. */
  missing: string;
  onPictureError: BookHold["onPictureError"];
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-swi-field", className)}>
      {file ? (
        // Unoptimized: the address is short lived, or already the file.
        <Image
          key={file.key}
          src={file.url}
          alt={alt}
          width={file.width ?? 1024}
          height={file.height ?? 768}
          unoptimized
          onError={() => onPictureError(file.key)}
          className="block h-auto w-full"
        />
      ) : (
        <div className="flex aspect-4/3 items-center justify-center bg-swi-track p-4 text-center font-bold text-swi-warning-ink">
          {!coming && missing}
        </div>
      )}
      {/* Always there, so a screen reader hears what is put into it. */}
      <div
        role="status"
        className={coming ? "absolute inset-0 flex items-center justify-center bg-swi-surface/75 p-4" : "sr-only"}
      >
        {coming && (
          <span className="flex items-center gap-2 rounded-swi-pill bg-swi-surface px-4 py-2 font-bold text-swi-accent-ink">
            <Spinner />
            {coming}
          </span>
        )}
      </div>
    </div>
  );
}

export function PagePicture({ hold, pageNumber }: { hold: BookHold; pageNumber: number }) {
  const { shown, onPictureError } = hold;
  const file = shown.book.pages[pageNumber - 1]?.picture ?? null;
  const words = file ? "Drawing a new picture..." : "Drawing this picture...";
  const failed = lastTryWords(shown, pageNumber);

  return (
    <>
      <ShownPicture
        file={file}
        alt={`The picture on page ${pageNumber}`}
        coming={isPictureComing(shown, pageNumber) ? words : null}
        missing="This picture could not be made."
        onPictureError={onPictureError}
      />
      {failed && <p className="font-bold text-swi-warning-ink">{failed}</p>}
    </>
  );
}
