// The one sound element of the book. A phone lets an element play once a press has started it, so
// the same element is used for every page.

export type VoiceEvents = {
  onEnded(take: number): void;
  onFailed(take: number): void;
  onRefused(take: number): void;
  /** The device stopped it, not us. */
  onInterrupted(take: number): void;
};

export type Voice = {
  /** Call inside a press: starts and stops the element at once, so later plays need no press. Makes no sound, keeps the place. */
  unlock(url: string): void;
  /** A new take starts at 0; the take that was paused carries on. */
  play(what: { url: string; take: number }): void;
  pause(): void;
  /** Where the voice is, from the sound's own clock. */
  positionMs(): number;
  dispose(): void;
};

/** A voice that makes no sound for this long counts as one that will not load. */
export const NO_SOUND_MS = 10_000;

export function createVoice(events: VoiceEvents, audio: HTMLAudioElement = new Audio()): Voice {
  let loadedUrl: string | null = null;
  let loadedTake: number | null = null;
  /** The take that should be sounding, or null when paused or done. Every event asks it first. */
  let playing: number | null = null;
  /** The source did not load or play, so it is loaded again before the next play. */
  let broken = false;
  /** Which play() a rejection belongs to: an earlier one's can arrive late. */
  let attempt = 0;
  let soundWait: ReturnType<typeof setTimeout> | undefined;
  const listening = new AbortController();

  const stopWaiting = () => clearTimeout(soundWait);
  const waitForSound = () => {
    stopWaiting();
    soundWait = setTimeout(() => {
      audio.pause();
      fail();
    }, NO_SOUND_MS);
  };

  /** Ends the take that should be sounding and gives it back, or null when there is none. */
  const stop = () => {
    const take = playing;
    playing = null;
    stopWaiting();
    return take;
  };

  function fail() {
    broken = true;
    const take = stop();
    if (take !== null) events.onFailed(take);
  }

  const load = (url: string, place: number) => {
    loadedUrl = url;
    broken = false;
    audio.src = url;
    audio.currentTime = place;
  };
  const isBroken = () => broken || audio.error !== null;

  // An event can be left over from the take before, so each one also asks the element if it holds.
  const on = (type: string, handle: () => void) =>
    audio.addEventListener(type, handle, { signal: listening.signal });

  on("ended", () => {
    if (!audio.ended) return;
    const take = stop();
    if (take !== null) events.onEnded(take);
  });
  on("error", () => {
    if (audio.error) fail();
  });
  on("pause", () => {
    // Not the pause at the end of a voice, nor one of ours that a play has already followed.
    if (!audio.paused || audio.ended) return;
    const take = stop();
    if (take !== null) events.onInterrupted(take);
  });
  on("play", () => {
    // A headset or the lock screen started it. The play of an unlock is paused again by now.
    if (playing === null && !audio.paused) audio.pause();
  });
  on("playing", stopWaiting);
  on("waiting", () => {
    if (playing !== null) waitForSound();
  });

  return {
    unlock(url) {
      stop();
      if (url !== loadedUrl) {
        load(url, 0);
        loadedTake = null;
      } else if (isBroken()) {
        load(url, audio.currentTime);
      }
      // Cut short on purpose, or refused: either way the play() that follows is what counts.
      audio.play().catch(() => {});
      audio.pause();
    },

    play({ url, take }) {
      // Already sounding: no new "playing" event would come to end the wait.
      if (playing === take && !audio.paused) return;

      const carriesOn = take === loadedTake && url === loadedUrl;
      if (url !== loadedUrl || isBroken()) {
        load(url, carriesOn ? audio.currentTime : 0);
      } else if (!carriesOn) {
        // One that already sounds would send no new "playing" event to end the wait.
        audio.pause();
        audio.currentTime = 0;
      }
      loadedTake = take;
      playing = take;
      waitForSound();

      const current = ++attempt;
      audio.play().catch((error: unknown) => {
        if (current !== attempt) return;
        const name = error instanceof DOMException ? error.name : "";
        if (name === "AbortError") return;
        if (name !== "NotAllowedError") return fail();
        const refused = stop();
        if (refused !== null) events.onRefused(refused);
      });
    },

    pause() {
      stop();
      audio.pause();
    },

    positionMs: () => audio.currentTime * 1000,

    dispose() {
      stop();
      listening.abort();
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    },
  };
}
