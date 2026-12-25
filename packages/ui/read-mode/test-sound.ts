// The stand-in for the sound element, for tests: jsdom plays no sound.

type Play = { resolve: () => void; reject: (error: unknown) => void };

export class FakeAudio extends EventTarget {
  /** Every source set, so a test sees a source loaded again. */
  readonly srcSet: string[] = [];
  /** Every play, for the test to settle. */
  readonly plays: Play[] = [];
  paused = true;
  ended = false;
  preload = "";
  error: { code: number } | null = null;
  #src = "";
  #currentTime = 0;

  get currentTime(): number {
    return this.#currentTime;
  }

  /** As in a browser, a seek leaves the end behind. */
  set currentTime(seconds: number) {
    this.#currentTime = seconds;
    this.ended = false;
  }

  get src(): string {
    return this.#src;
  }

  /** As in a browser, a new source starts over: no place, no error, stopped. */
  set src(url: string) {
    this.#src = url;
    this.srcSet.push(url);
    this.#startOver();
  }

  play = vi.fn((): Promise<void> => {
    this.paused = false;
    return new Promise((resolve, reject) => {
      this.plays.push({ resolve, reject });
    });
  });

  /** The event comes later, as in a browser. */
  pause = vi.fn((): void => {
    if (this.paused) return;
    this.paused = true;
    queueMicrotask(() => this.dispatchEvent(new Event("pause")));
  });

  load = vi.fn((): void => this.#startOver());

  removeAttribute(name: string): void {
    if (name === "src") this.#src = "";
  }

  #startOver(): void {
    this.currentTime = 0;
    this.paused = true;
    this.ended = false;
    this.error = null;
  }
}

/** Puts a FakeAudio where `Audio` is, and records each one made. Undo with `vi.unstubAllGlobals()`. */
export function stubAudio(): { made: FakeAudio[] } {
  const made: FakeAudio[] = [];
  vi.stubGlobal(
    "Audio",
    class extends FakeAudio {
      constructor(src?: string) {
        super();
        made.push(this);
        if (src !== undefined) this.src = src;
      }
    },
  );
  return { made };
}
