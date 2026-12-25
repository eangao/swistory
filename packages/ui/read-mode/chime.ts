// The short sound of a tap, made in the browser. A book without it is still whole, so nothing here
// ever throws.

export type Chime = { ring(): void; dispose(): void };

/** Two high notes, the second a moment after the first. */
const NOTES = [
  { hertz: 880, after: 0 },
  { hertz: 1318.5, after: 0.09 },
];
/** The notes overlap: together they stay well under the voice. */
const PEAK = 0.07;
/** An exponential ramp cannot reach 0. */
const SILENCE = 0.0001;
const RISE_SECONDS = 0.01;
const NOTE_SECONDS = 0.5;

/** Makes its AudioContext on the first ring, inside the press, as a browser asks. */
export function createChime(): Chime {
  let context: AudioContext | null = null;
  let lastRingAt: number | null = null;

  return {
    ring() {
      try {
        context ??= new AudioContext();
        if (context.state !== "running") {
          context.resume().catch(() => {});
          // The clock stands still until it wakes: a second ring would sound on top of the first.
          if (context.currentTime === lastRingAt) return;
        }
        lastRingAt = context.currentTime;

        for (const { hertz, after } of NOTES) {
          const start = context.currentTime + after;
          const note = context.createOscillator();
          const loudness = context.createGain();
          note.frequency.setValueAtTime(hertz, start);
          loudness.gain.setValueAtTime(SILENCE, start);
          loudness.gain.exponentialRampToValueAtTime(PEAK, start + RISE_SECONDS);
          loudness.gain.exponentialRampToValueAtTime(SILENCE, start + NOTE_SECONDS);
          note.connect(loudness).connect(context.destination);
          note.start(start);
          note.stop(start + NOTE_SECONDS);
        }
      } catch {
        // No sound on this device: the stars and the bounce are answer enough.
      }
    },

    dispose() {
      context?.close().catch(() => {});
      context = null;
      lastRingAt = null;
    },
  };
}
