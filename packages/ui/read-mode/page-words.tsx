"use client";

import { useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import { SHEET_WORDS } from "./looks";
import type { ReadBook } from "./read-book";
import { toPieces } from "./words";

export type PageWordsProps = { text: string; ageBand: ReadBook["ageBand"]; litWord: number | null };

const SIZES: Record<ReadBook["ageBand"], string> = {
  "3-5": "text-[24px] font-bold landscape:text-[30px]",
  "6-8": "text-[20px] font-bold landscape:text-[24px]",
  "9-12": "text-[18px] font-semibold landscape:text-[19px]",
};

/** The page's words as written, with the one being spoken lit and kept in view. */
export function PageWords({ text, ageBand, litWord }: PageWordsProps) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const word = box?.querySelector<HTMLElement>("[data-lit]");
    if (!box || !word) return;
    const above = word.offsetTop < box.scrollTop;
    const below = word.offsetTop + word.offsetHeight > box.scrollTop + box.clientHeight;
    // Only this box moves; scrollIntoView would move the window too.
    if (above || below) box.scrollTop = word.offsetTop - (box.clientHeight - word.offsetHeight) / 2;
  }, [litWord]);

  return (
    <div ref={boxRef} data-scrolls className={SHEET_WORDS}>
      <p className={cn("my-auto", SIZES[ageBand], "leading-[1.45]")}>
        {toPieces(text).map((piece, index) =>
          piece.word === null ? (
            piece.text
          ) : (
            <span
              key={index}
              data-lit={piece.word === litWord || undefined}
              // The same room on every word, taken back by the margin, so that lighting one moves nothing.
              className={cn("-mx-[0.14em] rounded-swi-chip px-[0.14em]", piece.word === litWord && "bg-swi-accent")}
            >
              {piece.text}
            </span>
          ),
        )}
      </p>
    </div>
  );
}
