"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import type { FileView } from "@swistory/story-engine/contract";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";
import { isPictureComing, lastTryWords } from "@/lib/review-rules";
import type { BookHold } from "./use-book";

const LOST = "This picture could not be loaded. Check your connection and load the page again.";
const EMPTY = "flex aspect-4/3 items-center justify-center bg-swi-track p-4 text-center font-bold text-swi-warning-ink";

/** A picture of a book. While a new one is made a soft cover lies over the old one, which stays until then. */
export function ShownPicture({
  file,
  alt,
  coming,
  missing,
  onPictureError,
  onLoaded,
  className,
}: {
  file: FileView | null;
  alt: string;
  /** Said on the soft cover. Null when no new picture is on its way. */
  coming: string | null;
  /** Said in the place of a picture that is not there, and not on its way. */
  missing: string;
  onPictureError: BookHold["onPictureError"];
  /** Told the key of a picture once it can be seen. Must be the same function at every draw. */
  onLoaded?: (key: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-swi-field", className)}>
      {file ? (
        <LoadingPicture
          key={file.key}
          file={file}
          alt={alt}
          isCovered={coming !== null}
          onPictureError={onPictureError}
          onLoaded={onLoaded}
        />
      ) : (
        <div className={EMPTY}>{!coming && missing}</div>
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

/** Given a key by its file. Its address can change, and is asked for anew once when it does not work. */
function LoadingPicture({
  file: { key, url, width, height },
  alt,
  isCovered,
  onPictureError,
  onLoaded,
}: {
  file: FileView;
  alt: string;
  /** A new one is on its way, which is said over this one. */
  isCovered: boolean;
  onPictureError: BookHold["onPictureError"];
  onLoaded: ((key: string) => void) | undefined;
}) {
  /** The address that failed with no other one to try. */
  const [lostUrl, setLostUrl] = useState<string | null>(null);
  const isLost = lostUrl === url;

  // Not Image's own `onLoad`: it is also called for a broken picture, and then not for a later try that works.
  const watch = useCallback(
    (image: HTMLImageElement) => {
      const tell = () => {
        if (image.naturalWidth > 0) onLoaded?.(key);
      };
      // It can be there already: from the cache, or drawn by the server and loaded before the page woke up.
      if (image.complete) tell();
      image.addEventListener("load", tell);
      return () => image.removeEventListener("load", tell);
    },
    [key, onLoaded],
  );

  // Kept the same from draw to draw: with a new one, Image loads the picture again.
  const onError = useCallback(async () => {
    await onPictureError(key);
    setLostUrl(url);
  }, [key, url, onPictureError]);

  return (
    <>
      {!isLost && (
        // Unoptimized: the address is short lived, or already the file.
        <Image
          ref={watch}
          src={url}
          alt={alt}
          width={width ?? 1024}
          height={height ?? 768}
          unoptimized
          onError={onError}
          className="block h-auto w-full"
        />
      )}
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className={isLost ? EMPTY : "sr-only"}>
        {isLost && !isCovered ? LOST : null}
      </p>
    </>
  );
}

export function PagePicture({
  hold,
  pageNumber,
  onLoaded,
}: {
  hold: BookHold;
  pageNumber: number;
  onLoaded: (key: string) => void;
}) {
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
        onLoaded={onLoaded}
      />
      {failed && <p className="font-bold text-swi-warning-ink">{failed}</p>}
    </>
  );
}
