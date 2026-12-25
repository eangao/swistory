/** @vitest-environment jsdom */
import { createChime } from "./chime";

class FakeParam {
  readonly values: number[] = [];
  setValueAtTime = (value: number) => void this.values.push(value);
  exponentialRampToValueAtTime = (value: number) => void this.values.push(value);
}

const node = () => ({ connect: vi.fn((next: unknown) => next) });

class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  static firstState = "running";
  state = FakeAudioContext.firstState;
  currentTime = 5;
  destination = {};
  oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  gains: { gain: FakeParam }[] = [];
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());

  constructor() {
    FakeAudioContext.made.push(this);
  }

  createOscillator() {
    const oscillator = { ...node(), frequency: new FakeParam(), start: vi.fn(), stop: vi.fn() };
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain() {
    const gain = { ...node(), gain: new FakeParam() };
    this.gains.push(gain);
    return gain;
  }
}

beforeEach(() => {
  FakeAudioContext.made = [];
  FakeAudioContext.firstState = "running";
  vi.stubGlobal("AudioContext", FakeAudioContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("makes its context on the first ring, and only one", () => {
  const chime = createChime();
  expect(FakeAudioContext.made).toHaveLength(0);

  chime.ring();
  chime.ring();
  expect(FakeAudioContext.made).toHaveLength(1);
});

it("sounds on every ring, and never louder than 0.15", () => {
  const chime = createChime();
  chime.ring();
  const [context] = FakeAudioContext.made;
  const perRing = context!.oscillators.length;
  expect(perRing).toBeGreaterThan(0);

  chime.ring();
  expect(context!.oscillators).toHaveLength(perRing * 2);
  for (const oscillator of context!.oscillators) {
    expect(oscillator.start).toHaveBeenCalledTimes(1);
    expect(oscillator.stop).toHaveBeenCalledTimes(1);
  }
  // The notes overlap, so it is their sum that must stay quiet.
  const peaks = context!.gains.slice(0, perRing).map(({ gain }) => Math.max(...gain.values));
  expect(peaks).toHaveLength(perRing);
  expect(peaks.reduce((sum, peak) => sum + peak, 0)).toBeLessThanOrEqual(0.15);
});

it("wakes a context the browser holds back, and no other", () => {
  createChime().ring();
  expect(FakeAudioContext.made[0]!.resume).not.toHaveBeenCalled();

  FakeAudioContext.firstState = "suspended";
  createChime().ring();
  expect(FakeAudioContext.made[1]!.resume).toHaveBeenCalledTimes(1);
});

it("rings once, not all at once, for the taps made before the sound wakes", () => {
  FakeAudioContext.firstState = "suspended";
  const chime = createChime();
  chime.ring();
  const [context] = FakeAudioContext.made;
  const perRing = context!.oscillators.length;
  chime.ring();
  chime.ring();
  expect(context!.oscillators).toHaveLength(perRing);
  // Each tap is a press, and any of them may be the one that wakes it.
  expect(context!.resume).toHaveBeenCalledTimes(3);

  context!.state = "running";
  chime.ring();
  expect(context!.oscillators).toHaveLength(perRing * 2);

  // Held back again later: what waited before has long sounded.
  context!.state = "suspended";
  context!.currentTime = 9;
  chime.ring();
  expect(context!.oscillators).toHaveLength(perRing * 3);
});

it("stays quiet where there is no AudioContext, or one that throws", () => {
  vi.stubGlobal("AudioContext", undefined);
  const chime = createChime();
  expect(() => chime.ring()).not.toThrow();
  expect(() => chime.dispose()).not.toThrow();

  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        throw new Error("no sound here");
      }
    },
  );
  expect(() => createChime().ring()).not.toThrow();
});

it("closes its context when it is disposed", () => {
  const chime = createChime();
  chime.ring();
  chime.dispose();
  chime.dispose();

  expect(FakeAudioContext.made[0]!.close).toHaveBeenCalledTimes(1);
});
