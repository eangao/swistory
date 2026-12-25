"use client";

import { Play } from "lucide-react";
import { cn } from "../lib/utils";
import { HomeLink } from "./bars";
import { BIG_BUTTON, WHITE, YELLOW } from "./looks";
import { PictureFrame } from "./picture-frame";
import type { ReadBook } from "./read-book";

export type CoverScreenProps = {
  book: ReadBook;
  backHref: string;
  onReadToMe: () => void;
  onReadMyself: () => void;
};

const COVER_BUTTON =
  "w-full gap-3 px-8 text-[24px] leading-none landscape:w-auto landscape:self-start landscape:[@media(max-height:500px)]:text-[22px]";
const FIRST_BUTTON =
  "landscape:min-h-20 landscape:text-[30px] landscape:[@media(max-height:500px)]:min-h-swi-touch-read";

/** What kind of story it is. A character-building story is never called a Bible story. */
function storyLine({ kind, scriptureRef, value }: ReadBook): string {
  if (kind === "bible") return ["A Bible story", scriptureRef].filter(Boolean).join(" · ");
  const name = value && value.charAt(0).toUpperCase() + value.slice(1);
  return ["A character-building story", name].filter(Boolean).join(" · ");
}

/** The whole window before the first page. It fills the element it is put in. */
export function CoverScreen({ book, backHref, onReadToMe, onReadMyself }: CoverScreenProps) {
  const hasVoice = book.pages.some((page) => page.narration);

  return (
    <div className="flex size-full flex-col gap-3.5 p-3.5 landscape:gap-5 landscape:p-7 landscape:[@media(max-height:500px)]:gap-2 landscape:[@media(max-height:500px)]:p-3.5">
      <div className="flex shrink-0">
        <HomeLink href={backHref} />
      </div>
      <div className="min-h-0 flex-1 [container-type:size]">
        <div className="mx-auto flex size-full max-w-[1200px] flex-col gap-3.5 landscape:flex-row landscape:items-center landscape:gap-8">
          <PictureFrame
            picture={book.cover}
            alt={`The cover of ${book.title}`}
            className="w-[min(100%,45cqh*4/3)] shrink-0 self-center rounded-[24px] landscape:w-[min(58cqw,100cqh*4/3)] landscape:[@media(max-height:500px)]:w-[min(45cqw,100cqh*4/3)]"
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center gap-3 landscape:max-h-full landscape:gap-5 landscape:[@media(max-height:500px)]:gap-2">
            {/* A long title scrolls here, so the buttons stay in reach. */}
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto landscape:gap-4 landscape:[@media(max-height:500px)]:gap-1">
              <h1 className="font-display text-[30px] leading-[1.1] font-bold text-swi-primary-fg landscape:text-[46px] landscape:[@media(max-height:500px)]:text-[26px]">
                {book.title}
              </h1>
              <p className="text-[18px] font-bold text-swi-accent landscape:text-[21px] landscape:[@media(max-height:500px)]:text-[16px]">
                {storyLine(book)}
              </p>
            </div>
            {hasVoice ? (
              <>
                <button
                  type="button"
                  onClick={onReadToMe}
                  className={cn(BIG_BUTTON, YELLOW, COVER_BUTTON, FIRST_BUTTON)}
                >
                  <Play className="size-7 fill-current" />
                  Read to me
                </button>
                <button type="button" onClick={onReadMyself} className={cn(BIG_BUTTON, WHITE, COVER_BUTTON)}>
                  I will read it myself
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onReadMyself}
                className={cn(BIG_BUTTON, YELLOW, COVER_BUTTON, FIRST_BUTTON)}
              >
                Read the book
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
