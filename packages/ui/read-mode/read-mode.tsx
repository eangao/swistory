"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { EndControls, PageControls, TopBar } from "./bars";
import { createChime, type Chime } from "./chime";
import { CoverScreen } from "./cover-screen";
import { EndSheet } from "./end-sheet";
import { playTurn, stopMovement } from "./movement";
import { PageSheet } from "./page-sheet";
import type { ReadBook } from "./read-book";
import { callsForNext, saysPause } from "./reading";
import { useFetchAhead } from "./use-fetch-ahead";
import { useLitWord } from "./use-lit-word";
import { useReading } from "./use-reading";
import { useTurning } from "./use-turning";

export type ReadModeProps = {
  /** From `toReadBook`, never a whole BookView. */
  book: ReadBook;
  settings: { movement: boolean; tapSounds: boolean; autoPageTurn: boolean };
  backHref: string;
  moreBooksHref?: string;
  closingVerseText?: string;
};

const COVER = 0;

/** The same space around the book and between its parts as the cover screen has. */
const BOOK_LAYER =
  "absolute inset-0 flex flex-col gap-3.5 p-3.5 landscape:gap-5 landscape:p-7 landscape:[@media(max-height:500px)]:gap-2 landscape:[@media(max-height:500px)]:p-3.5";

/** Moves the focus to the place arrived at when a turn takes away what had it. */
function keepFocus(arriving: HTMLElement | undefined) {
  const focused = document.activeElement;
  if (focused && focused !== document.body && !focused.closest("[inert]")) return;
  arriving?.focus({ preventScroll: true });
}

/** A held Enter would press a button again and again, and run through the book. */
function pressOnce(event: KeyboardEvent) {
  if (event.key !== "Enter" || !event.repeat) return;
  if (event.target instanceof Element && event.target.closest("button")) event.preventDefault();
}

/** A story book, read from its cover to its end, over the whole window. */
export function ReadMode({ book, settings, backHref, moreBooksHref, closingVerseText }: ReadModeProps) {
  const { state, dispatch, readToMe, positionMs } = useReading(book, settings.autoPageTurn);
  const { place, turn } = state;
  const litWord = useLitWord(book.pages[place - 1], state, positionMs);
  useFetchAhead(book, place);

  const rootRef = useRef<HTMLDivElement>(null);
  const bookLayerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  /** The cover and the sheets that are drawn now, by their place. */
  const placesRef = useRef(new Map<number, HTMLElement>());
  const chimeRef = useRef<Chime | null>(null);

  const goNext = () => dispatch({ type: "next" });
  const goBack = () => dispatch({ type: "back" });
  useTurning(stageRef, { onNext: goNext, onBack: goBack });

  useEffect(() => {
    const chime = createChime();
    chimeRef.current = chime;
    return () => chime.dispose();
  }, []);

  useLayoutEffect(() => {
    if (!turn) return;
    const { id, from, to } = turn;
    keepFocus(placesRef.current.get(to));

    const kind = from === COVER || to === COVER ? "fade" : "sheet";
    // To and from the cover the bars fade too, so there it is the whole book that comes or goes.
    const moving = (at: number) =>
      kind === "fade" && at !== COVER ? bookLayerRef.current : placesRef.current.get(at);
    const [leaving, arriving] = [moving(from), moving(to)];
    if (!leaving || !arriving) return;

    const playing = playTurn(
      { kind, forward: to > from, from: leaving, to: arriving, leaf: leafRef.current },
      () => dispatch({ type: "turn-done", id }),
    );
    window.addEventListener("resize", playing.finish);
    return () => {
      window.removeEventListener("resize", playing.finish);
      playing.cancel();
    };
  }, [turn, dispatch]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (root) stopMovement(root);
    };
  }, []);

  const pageCount = book.pages.length;
  const placeName = place === COVER ? "The cover" : place > pageCount ? "The End" : `Page ${place} of ${pageCount}`;

  // While a turn plays, both places are drawn. The sheet arriving comes last, so it covers the one
  // left when the turn takes its styles away, a moment before React takes that one out. A cover or
  // book layer covers nothing, so a fade keeps the layer left unseen until then.
  const drawn = turn ? [turn.from, turn.to] : [place];
  const layers = new Set(drawn.map((at) => (at === COVER ? "cover" : "book")));

  const drawnAt = (at: number) => (element: HTMLElement | null) => {
    if (!element) return;
    const places = placesRef.current;
    places.set(at, element);
    return () => {
      places.delete(at);
    };
  };

  const drawSheet = (at: number) => {
    const page = book.pages[at - 1];
    return (
      <div key={at} ref={drawnAt(at)} tabIndex={-1} data-place={at} inert={at !== place} className="absolute inset-0 outline-none">
        {page ? (
          <PageSheet
            page={page}
            ageBand={book.ageBand}
            litWord={at === place ? litWord : null}
            drifting={settings.movement && !turn}
            onTap={() => {
              if (settings.tapSounds) chimeRef.current?.ring();
            }}
          />
        ) : (
          <EndSheet book={book} closingVerseText={closingVerseText} />
        )}
      </div>
    );
  };

  const drawBook = () => {
    // On the way to the cover, the page being left keeps its bars.
    const at = place === COVER && turn ? turn.from : place;
    const onAPage = at <= pageCount;
    return (
      <div key="book" ref={bookLayerRef} inert={place === COVER} className={BOOK_LAYER}>
        <TopBar title={book.title} backHref={backHref} count={onAPage ? { page: at, of: pageCount } : null} />
        {/* It does not clip: the folding page rises above it. */}
        <div ref={stageRef} className="relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom">
          {drawn.filter((shown) => shown !== COVER).map(drawSheet)}
          <div ref={leafRef} className="pointer-events-none absolute inset-0" />
        </div>
        {onAPage ? (
          <PageControls
            page={at}
            of={pageCount}
            hasVoice={Boolean(book.pages[at - 1]?.narration)}
            saysPause={saysPause(state)}
            callsForNext={callsForNext(state)}
            onBack={goBack}
            onReadToMe={readToMe}
            onPause={() => dispatch({ type: "pause" })}
            onNext={goNext}
          />
        ) : (
          <EndControls
            onBack={goBack}
            onReadAgain={() => dispatch({ type: "read-again" })}
            moreBooksHref={moreBooksHref}
          />
        )}
      </div>
    );
  };

  const drawCover = () => (
    <div
      key="cover"
      data-place={COVER}
      ref={drawnAt(COVER)}
      tabIndex={-1}
      inert={place !== COVER}
      className="absolute inset-0 outline-none"
    >
      <CoverScreen
        book={book}
        backHref={backHref}
        onReadToMe={readToMe}
        onReadMyself={() => dispatch({ type: "read-myself" })}
      />
    </div>
  );

  return (
    <div ref={rootRef} onKeyDown={pressOnce} className="fixed inset-0 overflow-hidden bg-swi-primary">
      <p role="status" className="sr-only">
        {placeName}
      </p>
      {[...layers].map((layer) => (layer === "cover" ? drawCover() : drawBook()))}
    </div>
  );
}
