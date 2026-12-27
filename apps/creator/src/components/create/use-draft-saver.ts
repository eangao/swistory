"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { DraftChoices } from "@/lib/create-state";
import { saveDraft } from "@/server/create-actions";

// The draft that saves itself (the design, section 5). The rules are in DraftSaver; the hook under it
// tells it what the screen shows and when the grown-up goes away.

export type SaveState = "idle" | "waiting" | "saving" | "saved" | "failed" | "no_passage" | "started" | "gone";
type OpenedDraft = { id: string; choices: DraftChoices };
type Snapshot = { bookId: string | null; state: SaveState };

const TYPING_PAUSE_MS = 1000;
/** What is typed waits for a pause. Everything else is a tap, or a new plan, and saves at once. */
const TYPED: readonly (keyof DraftChoices)[] = ["idea", "storyPlan"];

const changedFields = (a: DraftChoices, b: DraftChoices) =>
  (Object.keys(a) as (keyof DraftChoices)[]).filter((field) => a[field] !== b[field]);
const same = (a: DraftChoices | null, b: DraftChoices | null) =>
  a === b || (a !== null && b !== null && changedFields(a, b).length === 0);

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

class DraftSaver {
  private snapshot: Snapshot;
  private readonly listeners = new Set<() => void>();

  /** What the screen shows. Null while there is no plan to save. */
  private shown: DraftChoices | null;
  /** The last choices that could be saved. They outlive their plan, so that a failed save can be tried again. */
  private wanted: DraftChoices | null;
  /** What the server holds. Null when there is no draft, or when a save failed and nobody can tell. */
  private saved: DraftChoices | null;
  /** What is on its way to the server. */
  private sending: DraftChoices | null = null;

  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The saves under way, one after the other. */
  private running: Promise<void> | null = null;
  /** Something wanted to send while a save was on its way. */
  private sendAgain = false;
  private held = false;
  /** The draft is started or gone, or the page is being sent elsewhere: nothing is sent any more. */
  private over = false;
  private onPage = false;

  constructor(draft: OpenedDraft | null) {
    this.snapshot = { bookId: draft?.id ?? null, state: "idle" };
    this.shown = this.wanted = this.saved = draft?.choices ?? null;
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

  /** Something on the screen has not been sent. */
  private hasUnsent(): boolean {
    return !this.over && this.wanted !== null && !same(this.wanted, this.sending ?? this.saved);
  }

  /** Closing the tab now would lose something. */
  hasUnsaved(): boolean {
    return this.sending !== null || this.hasUnsent();
  }

  /** The screen shows these choices now. Called on every render, so most calls bring nothing new. */
  show(choices: DraftChoices | null) {
    const before = this.shown;
    if (same(before, choices)) return;
    this.shown = choices;
    if (choices) this.wanted = choices;

    const typing = before && choices && changedFields(before, choices).every((field) => TYPED.includes(field));
    this.stopWaiting();
    this.settle();
    if (!typing) this.flush();
    else if (this.hasUnsent()) this.timer = setTimeout(this.flush, TYPING_PAUSE_MS);
  }

  /** Says "waiting" or "saved" between saves. A failure stays on the screen until the next try. */
  private settle() {
    const { state } = this.snapshot;
    if (this.over || this.sending || state === "failed" || state === "no_passage") return;
    if (this.hasUnsent()) this.set({ state: "waiting" });
    else if (state === "waiting") this.set({ state: "saved" });
  }

  private stopWaiting() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  readonly flush = () => {
    if (this.held || !this.hasUnsent()) return;
    if (this.running) this.sendAgain = true;
    else void this.run();
  };

  readonly hold = async (): Promise<string | null> => {
    this.held = true;
    this.sendAgain = false;
    this.stopWaiting();
    await this.running;
    if (this.snapshot.bookId === null && this.hasUnsaved()) await this.run();
    // The start saves what the screen shows, so what the server holds is not known after it.
    if (this.hasUnsent()) this.saved = null;
    return this.snapshot.state === "gone" ? null : this.snapshot.bookId;
  };

  readonly release = () => {
    this.held = false;
    this.flush();
  };

  /** Joins the saves under way, or begins them. Rejects only with a redirect, which is Next's to catch. */
  private run(): Promise<void> {
    this.running ??= this.saveInTurn().finally(() => (this.running = null));
    return this.running;
  }

  private async saveInTurn() {
    do {
      this.sendAgain = false;
      this.stopWaiting();
      await this.saveOnce();
    } while (this.sendAgain && this.hasUnsent());
  }

  private async saveOnce() {
    const choices = this.wanted;
    if (!choices) return;
    const { bookId } = this.snapshot;
    this.sending = choices;
    this.set({ state: "saving" });
    try {
      const answer = await saveDraft({ bookId, choices });
      this.sending = null;
      if (answer.status === "saved") {
        this.saved = choices;
        this.set({ bookId: answer.bookId, state: this.hasUnsent() ? "waiting" : "saved" });
        if (bookId === null) await this.nameInAddress(answer.bookId);
      } else if (answer.status === "started" || answer.status === "gone") {
        this.over = true;
        this.stopWaiting();
        this.set({ state: answer.status });
      } else {
        this.fail(answer.status === "no_passage" ? "no_passage" : "failed");
      }
    } catch (error) {
      this.fail("failed");
      try {
        unstable_rethrow(error);
      } catch (redirect) {
        this.over = true;
        this.stopWaiting();
        throw redirect;
      }
    }
  }

  private fail(state: "failed" | "no_passage") {
    this.sending = null;
    // The save may have landed and only its answer been lost.
    this.saved = null;
    this.set({ state });
  }

  /**
   * A reload then opens this draft. In a task of its own: Next's router drops a server action sent in
   * the same task as an address change, and its promise never settles.
   */
  private async nameInAddress(bookId: string) {
    await nextTask();
    if (!this.onPage) return;
    window.history.replaceState(null, "", `/create?book=${bookId}`);
    await nextTask();
  }

  /** Listens for the grown-up going away. Gives back what to do when the page is left. */
  readonly attach = () => {
    this.onPage = true;
    const onHide = () => {
      if (document.visibilityState === "hidden") this.flush();
    };
    const onClose = (event: BeforeUnloadEvent) => {
      if (this.hasUnsaved()) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onClose);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onClose);
      this.onPage = false;
      this.stopWaiting();
      this.flush();
    };
  };
}

/** `draft` is read once: the page draws again with the saved draft while the grown-up types on. */
export function useDraftSaver({ choices, draft }: { choices: DraftChoices | null; draft: OpenedDraft | null }): {
  bookId: string | null;
  state: SaveState;
  /** Sends what waits now: a field lost focus, or Try again. */
  flush(): void;
  /** Stops saving, waits for the save on its way, makes the first save if none was made. The draft's id, or null when there is none. */
  hold(): Promise<string | null>;
  release(): void;
} {
  const [saver] = useState(() => new DraftSaver(draft));
  const { bookId, state } = useSyncExternalStore(saver.subscribe, saver.read, saver.read);

  useEffect(() => saver.attach(), [saver]);
  useEffect(() => saver.show(choices), [saver, choices]);

  return { bookId, state, flush: saver.flush, hold: saver.hold, release: saver.release };
}
