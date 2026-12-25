"use client";

import { ChevronLeft, ChevronRight, House, Pause, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import { BAR_WORDS, BIG_BUTTON, FOCUS_ON_BLUE, WHITE, YELLOW } from "./looks";
import { startPulse } from "./movement";
import { useSkipsAnimations } from "./use-skips-animations";

const BOTTOM_BAR = "flex items-center gap-3 landscape:gap-5";
/** The word beside an icon: named for everyone, drawn only where there is room. */
const WORD_WHEN_BESIDE = "sr-only landscape:not-sr-only";

export type HomeLinkProps = { href: string };

export function HomeLink({ href }: HomeLinkProps) {
  return (
    <a
      href={href}
      className={cn(
        "inline-flex size-[52px] shrink-0 items-center justify-center gap-2 rounded-swi-pill bg-swi-surface text-[18px] font-bold text-swi-ink landscape:h-14 landscape:w-auto landscape:px-5 landscape:[@media(max-height:500px)]:h-swi-touch",
        FOCUS_ON_BLUE,
      )}
    >
      <House className="size-6" />
      <span className={WORD_WHEN_BESIDE}>Home</span>
    </a>
  );
}

export type TopBarProps = {
  title: string;
  backHref: string;
  /** Null at the end, which is not a story page. */
  count: { page: number; of: number } | null;
};

export function TopBar({ title, backHref, count }: TopBarProps) {
  return (
    <div className="flex items-center gap-2.5 text-swi-primary-fg landscape:gap-4">
      <HomeLink href={backHref} />
      <h1 className="line-clamp-2 min-w-0 flex-1 font-display text-[18px] leading-[1.15] font-bold landscape:text-center landscape:text-[24px] landscape:[@media(max-height:500px)]:hidden">
        {title}
      </h1>
      {count && (
        <p className="ml-auto flex min-h-9 shrink-0 items-center rounded-swi-pill bg-swi-primary-hover px-3 text-[15px] font-bold landscape:min-h-14 landscape:px-5 landscape:text-[18px] landscape:[@media(max-height:500px)]:min-h-swi-touch">
          <span className="hidden whitespace-pre landscape:inline">{"Page "}</span>
          {`${count.page} of ${count.of}`}
        </p>
      )}
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" aria-label="Back" onClick={onBack} className={cn(BIG_BUTTON, WHITE, "w-swi-touch-read")}>
      <ChevronLeft className="size-8" strokeWidth={3} />
    </button>
  );
}

const DOT_LOOKS = {
  read: "w-4 bg-swi-primary-fg/50",
  here: "w-10 bg-swi-accent",
  ahead: "w-4 bg-swi-primary-hover",
};

function Dots({ page, of }: { page: number; of: number }) {
  return (
    <div
      aria-hidden="true"
      className="hidden min-w-0 flex-1 flex-wrap justify-center gap-3 landscape:flex landscape:[@media(max-height:500px)]:hidden"
    >
      {Array.from({ length: of }, (_, index) => {
        const number = index + 1;
        const place = number === page ? "here" : number < page ? "read" : "ahead";
        return <span key={number} data-dot={place} className={cn("h-4 rounded-swi-pill", DOT_LOOKS[place])} />;
      })}
    </div>
  );
}

export type PageControlsProps = {
  page: number;
  of: number;
  hasVoice: boolean;
  /** The voice sounds, or the page is about to turn by itself: the button stops it. */
  saysPause: boolean;
  /** The voice has ended and the book waits for Next. */
  callsForNext: boolean;
  onBack: () => void;
  onReadToMe: () => void;
  onPause: () => void;
  onNext: () => void;
};

export function PageControls(props: PageControlsProps) {
  const { page, of, hasVoice, saysPause, callsForNext, onBack, onReadToMe, onPause, onNext } = props;
  const nextRef = useRef<HTMLButtonElement>(null);
  const skips = useSkipsAnimations();

  useEffect(() => {
    if (!callsForNext || skips || !nextRef.current) return;
    return startPulse(nextRef.current);
  }, [callsForNext, skips]);

  const VoiceIcon = saysPause ? Pause : Play;

  return (
    <div className={BOTTOM_BAR}>
      <BackButton onBack={onBack} />
      {hasVoice && (
        // One button whose words change, so the focus stays on it.
        <button
          type="button"
          onClick={saysPause ? onPause : onReadToMe}
          className={cn(BIG_BUTTON, YELLOW, BAR_WORDS)}
        >
          <VoiceIcon className="size-6 shrink-0 fill-current landscape:size-7" />
          {saysPause ? "Pause" : "Read to me"}
        </button>
      )}
      <Dots page={page} of={of} />
      <button
        ref={nextRef}
        type="button"
        data-calls={callsForNext || undefined}
        onClick={onNext}
        className={cn(
          BIG_BUTTON,
          callsForNext ? YELLOW : WHITE,
          "ml-auto w-swi-touch-read gap-2 text-[26px] leading-none landscape:w-auto landscape:pr-7 landscape:pl-8",
        )}
      >
        <span className={WORD_WHEN_BESIDE}>Next</span>
        <ChevronRight className="size-8" strokeWidth={3} />
      </button>
    </div>
  );
}

/** A second quick press on Next lands on Read again, which has just taken its place. */
export const READ_AGAIN_AFTER_MS = 600;

export type EndControlsProps = {
  onBack: () => void;
  onReadAgain: () => void;
  /** With none, there is no More books. */
  moreBooksHref?: string;
};

export function EndControls({ onBack, onReadAgain, moreBooksHref }: EndControlsProps) {
  const awakeAt = useRef(Infinity);

  useEffect(() => {
    awakeAt.current = performance.now() + READ_AGAIN_AFTER_MS;
  }, []);

  return (
    <div className={BOTTOM_BAR}>
      <BackButton onBack={onBack} />
      {/* Before Read again: the last place in the row was Next's, and this one leaves the book. */}
      {moreBooksHref && (
        <a href={moreBooksHref} className={cn(BIG_BUTTON, WHITE, BAR_WORDS)}>
          More books
        </a>
      )}
      <button
        type="button"
        onClick={() => {
          if (performance.now() >= awakeAt.current) onReadAgain();
        }}
        className={cn(BIG_BUTTON, YELLOW, BAR_WORDS)}
      >
        Read again
      </button>
    </div>
  );
}
