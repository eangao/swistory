"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useAsk } from "@/components/use-ask";
import { hasOpenJob, isBeingMade, type BookShown } from "@/lib/book-shown";
import { createKeeper, KEEP_MS } from "@/lib/keep-addresses";
import { needsTitle } from "@/lib/review-rules";
import { readBook, type ReadAnswer } from "@/server/book-actions";
import { drawCover } from "@/server/book-edit-actions";
import type { TitleAnswer } from "@/server/cover-title";

// The book behind every screen of it. BookHolder reads it again while something is being made and has
// the missing title drawn on the cover; the hook under it ties that to the screen.

type Snapshot = { shown: BookShown; unreachable: boolean; title: "idle" | "drawing" | "failed" };

const PAUSE_MS = 2000;
/** A read with no answer by now is counted as failed. */
const LOST_MS = 30_000;
/** This many reads in a row fail before the screen says so. */
const MANY_FAILURES = 3;
/** Tries at one title, when the server found the cover busy or changed and yet it looks the same. */
const TITLE_TRIES = 3;

/** What the missing title would be drawn from. Null when none is missing. */
function missingTitle(shown: BookShown): string | null {
  if (!needsTitle(shown)) return null;
  const { title, cover } = shown.book;
  return JSON.stringify([cover.art?.key, title, cover.titlePosition, cover.showReference]);
}

type Wanted = {
  key: string | null;
  tries: number;
  failed: boolean;
  /** Not asked for before this time. */
  notBefore: number;
};
const newWanted = (key: string | null): Wanted => ({ key, tries: 0, failed: false, notBefore: 0 });

class BookHolder {
  private snapshot: Snapshot;
  private readonly listeners = new Set<() => void>();
  private readonly bookId: string;
  private readonly keeper = createKeeper();
  /** When each picture that failed was given a new address. */
  private readonly renewed = new Map<string, number>();

  /** The pause before the next read, or the wait for the one under way. */
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastAsked = 0;
  /** The read whose answer counts. Null when none is under way. */
  private reading: number | null = null;
  private lastRead = Date.now();
  private failures = 0;
  /** Those who wait for the newest read. */
  private waiting: (() => void)[] = [];

  /** The title that is missing. */
  private wanted: Wanted = newWanted(null);
  private drawing = false;
  /** The pause before the title is asked for again. */
  private titleTimer: ReturnType<typeof setTimeout> | undefined;

  private onPage = false;
  /** The page is being sent elsewhere: nothing is asked any more. */
  private over = false;

  constructor(
    initial: BookShown,
    private readonly ask: ReturnType<typeof useAsk>,
  ) {
    this.bookId = initial.book.id;
    const shown = this.keeper.keep(initial, this.lastRead);
    this.snapshot = { shown, unreachable: false, title: missingTitle(shown) === null ? "idle" : "drawing" };
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly read = () => this.snapshot;

  private set(change: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }

  /** Ends when the newest read has ended, also when a later one took this one's place. */
  readonly refresh = (): Promise<void> => {
    if (this.over || !this.onPage) return Promise.resolve();
    const ended = this.nextRead();
    void this.readAgain();
    return ended;
  };

  private nextRead() {
    return new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private async readAgain() {
    const asked = ++this.lastAsked;
    this.reading = asked;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.land(asked, { status: "error" }), LOST_MS);
    this.land(asked, await this.ask<ReadAnswer>(() => readBook({ bookId: this.bookId }), { status: "error" }));
  }

  private land(asked: number, answer: ReadAnswer | null) {
    if (asked !== this.reading) return;
    this.stopReading();
    if (answer?.status === "shown") {
      this.lastRead = Date.now();
      this.failures = 0;
      this.set({ shown: this.keeper.keep(answer.shown, this.lastRead), unreachable: false });
      this.lookAtTitle();
    } else if (answer) {
      this.failures += 1;
      if (this.failures >= MANY_FAILURES) this.set({ unreachable: true });
    } else {
      this.over = true;
    }
    this.waiting.splice(0).forEach((resolve) => resolve());
    this.schedule();
  }

  private stopReading() {
    clearTimeout(this.timer);
    this.reading = null;
  }

  /** What is shown may be behind the server's. */
  private isMoving() {
    const { shown } = this.snapshot;
    return this.failures > 0 || hasOpenJob(shown) || isBeingMade(shown);
  }

  private schedule() {
    if (this.over || document.hidden || this.reading !== null || !this.isMoving()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.readAgain(), PAUSE_MS);
  }

  private readonly onVisibility = () => {
    if (this.over || this.reading !== null) return;
    if (document.hidden) clearTimeout(this.timer);
    else if (this.isMoving() || Date.now() - this.lastRead > KEEP_MS) void this.readAgain();
  };

  readonly onPictureError = (key: string): Promise<void> => {
    const before = this.renewed.get(key);
    // The new address failed too, so it is not the address. One that has run out since is worth a try.
    if (before !== undefined && Date.now() - before < KEEP_MS) return Promise.resolve();
    this.renewed.set(key, Date.now());
    this.keeper.forget(key);
    // The read under way brings the new address.
    return this.reading === null ? this.refresh() : this.nextRead();
  };

  readonly drawTitle = () => {
    this.wanted = newWanted(this.wanted.key);
    this.lookAtTitle();
  };

  /** Has the title drawn when it is missing: once, unless the server could not do it just then. */
  private lookAtTitle() {
    if (this.over || !this.onPage) return;
    const key = missingTitle(this.snapshot.shown);
    if (key !== this.wanted.key) this.wanted = newWanted(key);
    const { wanted } = this;
    if (key !== null && !this.drawing && wanted.tries >= TITLE_TRIES) wanted.failed = true;

    const title = key === null ? "idle" : wanted.failed ? "failed" : "drawing";
    if (title !== this.snapshot.title) this.set({ title });
    clearTimeout(this.titleTimer);
    if (title !== "drawing" || this.drawing) return;
    const pause = wanted.notBefore - Date.now();
    if (pause > 0) this.titleTimer = setTimeout(() => this.lookAtTitle(), pause);
    else void this.askForTitle(wanted);
  }

  private async askForTitle(wanted: Wanted) {
    wanted.tries += 1;
    this.drawing = true;
    const answer = await this.ask<TitleAnswer>(() => drawCover({ bookId: this.bookId }), { status: "error" });
    this.drawing = false;
    if (!answer) this.over = true;
    if (this.over || !this.onPage) return;
    if (answer?.status === "error") {
      wanted.failed = true;
      this.lookAtTitle();
    } else {
      // Drawn, or not to be drawn as the cover is now: either way the book says what is next. When it
      // looks the same, whatever was in the way is given time to end.
      wanted.notBefore = Date.now() + PAUSE_MS;
      void this.refresh();
    }
  }

  /** Starts to watch. Gives back what to do when the page is left. */
  readonly attach = () => {
    this.onPage = true;
    document.addEventListener("visibilitychange", this.onVisibility);
    this.schedule();
    this.lookAtTitle();
    return () => {
      document.removeEventListener("visibilitychange", this.onVisibility);
      this.onPage = false;
      this.stopReading();
      clearTimeout(this.titleTimer);
    };
  };
}

/** `initial` is read once: a server action can draw the page again with a book older than what is shown. */
export function useBook(initial: BookShown): {
  shown: BookShown;
  /** Reads the book now. Ends when the newest read has ended, whether or not it brought an answer. */
  refresh(): Promise<void>;
  /** For a picture that did not load: one new address for each key. Ends when there is no more to wait for. */
  onPictureError(key: string): Promise<void>;
  /** Three reads in a row failed. Reading goes on. */
  unreachable: boolean;
  /** Drawing the title that is missing on the cover. */
  title: "idle" | "drawing" | "failed";
  /** "Try again" */
  drawTitle(): void;
} {
  const ask = useAsk();
  // Any render's `ask` does the same, so the first one is kept.
  const [holder] = useState(() => new BookHolder(initial, ask));
  const snapshot = useSyncExternalStore(holder.subscribe, holder.read, holder.read);

  useEffect(() => holder.attach(), [holder]);

  const { refresh, onPictureError, drawTitle } = holder;
  return { ...snapshot, refresh, onPictureError, drawTitle };
}

export type BookHold = ReturnType<typeof useBook>;
