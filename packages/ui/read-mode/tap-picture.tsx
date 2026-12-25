"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { cn } from "../lib/utils";
import { bounce, burstStars, startDrift } from "./movement";
import { PictureFrame } from "./picture-frame";
import type { ReadPage } from "./read-book";
import { useSkipsAnimations } from "./use-skips-animations";

export type TapPictureProps = { page: ReadPage; drifting: boolean; onTap: () => void };

type Point = { x: number; y: number };
const MIDDLE: Point = { x: 0.5, y: 0.5 };

/** Where a press was, in fractions of the element pressed. */
function pointIn({ currentTarget, clientX, clientY }: MouseEvent<HTMLElement>): Point {
  const { left, top, width, height } = currentTarget.getBoundingClientRect();
  if (!width || !height) return MIDDLE;
  return { x: (clientX - left) / width, y: (clientY - top) / height };
}

/** A page's picture, the place on it that answers a tap, and the label that does the same. */
export function TapPicture({ page, drifting, onTap }: TapPictureProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const movingRef = useRef<HTMLDivElement>(null);
  const stoppedPartWay = useRef(false);
  const skips = useSkipsAnimations();
  const { pageNumber, picture, description, tap } = page;
  const { spot } = tap;

  useEffect(() => {
    const moving = movingRef.current;
    if (!moving) return;
    if (skips) {
      moving.style.transform = "";
      stoppedPartWay.current = false;
      return;
    }
    if (!drifting) {
      stoppedPartWay.current = moving.style.transform !== "";
      return;
    }
    // A drift starts from the whole picture: from part way it would jump.
    if (stoppedPartWay.current) return;
    return startDrift(moving, pageNumber);
  }, [drifting, skips, pageNumber]);

  function answer(at: Point) {
    if (frameRef.current) bounce(frameRef.current);
    if (movingRef.current) burstStars(movingRef.current, at);
    onTap();
  }

  return (
    <div className="flex flex-col gap-2 landscape:gap-3.5 landscape:[@media(max-height:500px)]:gap-1.5">
      <PictureFrame
        picture={picture}
        alt={description}
        frameRef={frameRef}
        movingRef={movingRef}
        className="w-full rounded-[16px]"
      >
        {/* For a finger or a mouse; a keyboard and a screen reader have the label. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          // It is hidden from a screen reader, so a press must not move the focus to it.
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => answer(spot ? { x: spot.x, y: spot.y } : pointIn(event))}
          className={cn(
            "absolute cursor-pointer",
            spot
              ? "aspect-square min-h-swi-touch-read min-w-swi-touch-read -translate-x-1/2 -translate-y-1/2 rounded-full"
              : "inset-0",
          )}
          style={
            spot ? { left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.radius * 200}%` } : undefined
          }
        />
      </PictureFrame>
      <button
        type="button"
        onClick={() => answer(spot ? { x: spot.x, y: spot.y } : MIDDLE)}
        className="min-h-swi-touch w-full cursor-pointer rounded-swi-pill bg-swi-accent-soft px-3 text-center text-[18px] leading-tight font-bold text-swi-accent-ink outline-none focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid landscape:min-h-14 landscape:[@media(max-height:500px)]:min-h-swi-touch landscape:[@media(max-height:500px)]:text-[15px]"
      >
        {/* Beside, the sheet has room for two lines; a screen reader still has the whole label. */}
        <span className="wrap-break-word landscape:line-clamp-2">{`Tap ${tap.label}!`}</span>
      </button>
    </div>
  );
}
