import { FakeAudio, stubAudio } from "./test-sound";
import { createVoice, NO_SOUND_MS } from "./voice";

const URL_1 = "/files/page-1.mp3";
const URL_2 = "/files/page-2.mp3";

function setUp() {
  const audio = new FakeAudio();
  const events = { onEnded: vi.fn(), onFailed: vi.fn(), onRefused: vi.fn(), onInterrupted: vi.fn() };
  const voice = createVoice(events, audio as unknown as HTMLAudioElement);
  return { audio, events, voice };
}

/** Lets the events and promises the element queued arrive. */
const flush = () => vi.advanceTimersByTimeAsync(0);

const rejectWith = (name: string) => new DOMException("play failed", name);

function end(audio: FakeAudio) {
  audio.ended = true;
  audio.paused = true;
  audio.dispatchEvent(new Event("ended"));
}

function breakSource(audio: FakeAudio) {
  audio.error = { code: 2 };
  audio.dispatchEvent(new Event("error"));
}

const calls = (events: ReturnType<typeof setUp>["events"]) =>
  Object.values(events).flatMap((event) => event.mock.calls);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("playing and pausing", () => {
  it("plays a voice from its start", () => {
    const { audio, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });

    expect(audio.src).toBe(URL_1);
    expect(audio.currentTime).toBe(0);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it("makes its own element when it is given none", () => {
    const { made } = stubAudio();
    createVoice({ onEnded: vi.fn(), onFailed: vi.fn(), onRefused: vi.fn(), onInterrupted: vi.fn() }).play({
      url: URL_1,
      take: 1,
    });

    expect(made).toHaveLength(1);
    expect(made[0]!.src).toBe(URL_1);
  });

  it("carries on a paused take where it stopped, without loading again", () => {
    const { audio, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.currentTime = 2.5;
    voice.pause();
    voice.play({ url: URL_1, take: 1 });

    expect(audio.currentTime).toBe(2.5);
    expect(audio.srcSet).toEqual([URL_1]);
    expect(audio.paused).toBe(false);
  });

  it("starts a new take on the same url from the beginning", () => {
    const { audio, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.currentTime = 2.5;
    voice.play({ url: URL_1, take: 2 });

    expect(audio.currentTime).toBe(0);
  });

  it("leaves a take that is already playing alone", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.dispatchEvent(new Event("playing"));
    voice.play({ url: URL_1, take: 1 });
    vi.advanceTimersByTime(NO_SOUND_MS);

    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(events.onFailed).not.toHaveBeenCalled();
  });

  it("says where the voice is, from the sound's own clock", () => {
    const { audio, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.currentTime = 1.25;

    expect(voice.positionMs()).toBe(1250);
  });
});

describe("the end of a voice", () => {
  it("is told once, with the take", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 4 });
    end(audio);
    audio.dispatchEvent(new Event("ended"));
    await flush();

    expect(events.onEnded.mock.calls).toEqual([[4]]);
  });

  it("is not told after a pause", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.pause();
    end(audio);

    expect(events.onEnded).not.toHaveBeenCalled();
  });

  it("is not taken from the take before, when its event arrives late", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.ended = true;
    voice.play({ url: URL_1, take: 2 });
    audio.dispatchEvent(new Event("ended"));

    expect(events.onEnded).not.toHaveBeenCalled();
  });
});

describe("a voice that does not play", () => {
  it("is told once when the element errs and the play is rejected", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    breakSource(audio);
    audio.plays[0]!.reject(rejectWith("NotSupportedError"));
    await flush();

    expect(events.onFailed.mock.calls).toEqual([[1]]);
    expect(events.onRefused).not.toHaveBeenCalled();
  });

  it("is refused, not failed, when the browser wants a press", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.plays[0]!.reject(rejectWith("NotAllowedError"));
    await flush();

    expect(events.onRefused.mock.calls).toEqual([[1]]);
    expect(events.onFailed).not.toHaveBeenCalled();
  });

  it("is nothing when the play was only cut short", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.plays[0]!.reject(rejectWith("AbortError"));
    await flush();

    expect(calls(events)).toEqual([]);
  });

  it("is not told of the take before, when its rejection arrives late", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.play({ url: URL_2, take: 2 });
    audio.plays[0]!.reject(rejectWith("NotSupportedError"));
    await flush();

    expect(calls(events)).toEqual([]);
  });

  it("is not told of the take before, when its error event arrives late", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.play({ url: URL_2, take: 2 });
    audio.dispatchEvent(new Event("error"));

    expect(events.onFailed).not.toHaveBeenCalled();
  });

  it("is loaded again when it is played again", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    breakSource(audio);
    voice.play({ url: URL_1, take: 2 });

    expect(audio.srcSet).toEqual([URL_1, URL_1]);
    expect(audio.error).toBeNull();
    expect(events.onFailed.mock.calls).toEqual([[1]]);
  });

  it("is loaded again, at its place, when a paused take that erred carries on", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.currentTime = 2.5;
    voice.pause();
    breakSource(audio);
    expect(events.onFailed).not.toHaveBeenCalled();

    voice.play({ url: URL_1, take: 1 });
    expect(audio.srcSet).toEqual([URL_1, URL_1]);
    expect(audio.currentTime).toBe(2.5);

    breakSource(audio);
    expect(events.onFailed.mock.calls).toEqual([[1]]);
  });

  it("is loaded again when a paused take's play is rejected after the pause", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.pause();
    audio.plays[0]!.reject(rejectWith("NotSupportedError"));
    await flush();
    voice.play({ url: URL_1, take: 1 });

    expect(audio.srcSet).toEqual([URL_1, URL_1]);
    expect(events.onFailed).not.toHaveBeenCalled();
  });
});

describe("a voice that makes no sound", () => {
  it("fails after the wait, and the element is paused", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    vi.advanceTimersByTime(NO_SOUND_MS - 1);
    expect(events.onFailed).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(events.onFailed.mock.calls).toEqual([[1]]);
    expect(audio.paused).toBe(true);
  });

  it("does not fail once it is sounding", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.dispatchEvent(new Event("playing"));
    vi.advanceTimersByTime(NO_SOUND_MS * 2);

    expect(events.onFailed).not.toHaveBeenCalled();
  });

  it("is waited for again when the sound stalls", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.dispatchEvent(new Event("playing"));
    audio.dispatchEvent(new Event("waiting"));
    vi.advanceTimersByTime(NO_SOUND_MS);

    expect(events.onFailed.mock.calls).toEqual([[1]]);
  });

  it("is not waited for after a pause", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.pause();
    audio.dispatchEvent(new Event("waiting"));
    vi.advanceTimersByTime(NO_SOUND_MS);

    expect(events.onFailed).not.toHaveBeenCalled();
  });
});

describe("the device stopping the voice", () => {
  it("is told when a pause comes that was not asked for", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 3 });
    audio.pause();
    await flush();
    vi.advanceTimersByTime(NO_SOUND_MS);

    expect(events.onInterrupted.mock.calls).toEqual([[3]]);
    expect(events.onFailed).not.toHaveBeenCalled();
  });

  it("is not told of the pause at the end of the voice", () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.ended = true;
    audio.paused = true;
    audio.dispatchEvent(new Event("pause"));

    expect(events.onInterrupted).not.toHaveBeenCalled();
  });

  it("is not told of our own pause", async () => {
    const { events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.pause();
    await flush();

    expect(events.onInterrupted).not.toHaveBeenCalled();
  });

  it("is not told of our pause when a play followed at once", async () => {
    const { events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.pause();
    voice.play({ url: URL_1, take: 1 });
    await flush();

    expect(events.onInterrupted).not.toHaveBeenCalled();
  });
});

describe("unlock", () => {
  it("starts and stops the element at once, and tells nothing", async () => {
    const { audio, events, voice } = setUp();
    voice.unlock(URL_1);

    expect(audio.src).toBe(URL_1);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(true);

    audio.plays[0]!.reject(rejectWith("NotAllowedError"));
    await flush();
    vi.advanceTimersByTime(NO_SOUND_MS);
    expect(calls(events)).toEqual([]);
  });

  it("keeps the place when the url is the same", () => {
    const { audio, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    audio.currentTime = 2.5;
    voice.pause();
    voice.unlock(URL_1);

    expect(audio.currentTime).toBe(2.5);
    expect(audio.srcSet).toEqual([URL_1]);
  });

  it("leaves a play that follows working", async () => {
    const { audio, events, voice } = setUp();
    voice.unlock(URL_1);
    voice.play({ url: URL_1, take: 1 });
    audio.plays[0]!.reject(rejectWith("AbortError"));
    await flush();

    expect(audio.paused).toBe(false);
    expect(calls(events)).toEqual([]);
    end(audio);
    expect(events.onEnded.mock.calls).toEqual([[1]]);
  });
});

describe("dispose", () => {
  it("pauses, drops the source, and tells nothing after", async () => {
    const { audio, events, voice } = setUp();
    voice.play({ url: URL_1, take: 1 });
    voice.dispose();

    expect(audio.paused).toBe(true);
    expect(audio.src).toBe("");
    expect(audio.load).toHaveBeenCalled();

    audio.plays[0]!.reject(rejectWith("NotSupportedError"));
    end(audio);
    breakSource(audio);
    await flush();
    vi.advanceTimersByTime(NO_SOUND_MS);
    expect(calls(events)).toEqual([]);
  });
});
