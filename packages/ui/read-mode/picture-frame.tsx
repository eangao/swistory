"use client";

import { useState, type ReactNode, type Ref } from "react";
import { cn } from "../lib/utils";
import { fadeIn } from "./movement";
import type { ReadPicture } from "./read-book";

export type PictureFrameProps = {
  picture: ReadPicture;
  alt: string;
  frameRef?: Ref<HTMLDivElement>;
  /** The part that drifts: the picture, and what lies on it. */
  movingRef?: Ref<HTMLDivElement>;
  className?: string;
  children?: ReactNode;
};

const FRAME_SHAPE = 4 / 3;

/** A picture, whole, in a frame that keeps its place while the picture is on its way or if it never comes. */
export function PictureFrame({ picture, alt, frameRef, movingRef, className, children }: PictureFrameProps) {
  const [loaded, setLoaded] = useState(false);
  const shape = picture.width && picture.height ? picture.width / picture.height : FRAME_SHAPE;

  return (
    <div
      ref={frameRef}
      className={cn("relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-swi-ground", className)}
    >
      <div
        ref={movingRef}
        className={cn("relative shrink-0", shape >= FRAME_SHAPE ? "w-full" : "h-full")}
        style={{ aspectRatio: shape }}
      >
        <picture className="contents">
          <img
            // Drawn by the server or cached, it can be complete before React listens for its load. The class
            // is changed here as well, to what the next render gives: a turn copies the sheet before that.
            ref={(image) => {
              if (!image?.complete || image.naturalWidth === 0) return;
              image.classList.replace("opacity-0", "opacity-100");
              setLoaded(true);
            }}
            src={picture.url}
            alt={alt}
            onLoad={(event) => {
              if (loaded) return;
              fadeIn(event.currentTarget);
              setLoaded(true);
            }}
            // Until then a browser would draw its broken picture icon, or the alternative text.
            className={cn("block size-full object-contain", loaded ? "opacity-100" : "opacity-0")}
          />
        </picture>
        {children}
      </div>
    </div>
  );
}
