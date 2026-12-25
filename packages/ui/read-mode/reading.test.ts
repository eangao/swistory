import {
  AT_THE_COVER,
  callsForNext,
  nextReading,
  pageHasVoice,
  saysPause,
  type ReadingEvent,
  type ReadingRules,
} from "./reading";

const manual: ReadingRules = { voices: [true, true, true], autoPageTurn: false };
const auto: ReadingRules = { ...manual, autoPageTurn: true };
const gap: ReadingRules = { voices: [true, false, true], autoPageTurn: true };

const play = (rules: ReadingRules, ...events: ReadingEvent[]) =>
  events.reduce((state, event) => nextReading(state, event, rules), AT_THE_COVER);

const readToMe: ReadingEvent = { type: "read-to-me" };
const readMyself: ReadingEvent = { type: "read-myself" };
const pause: ReadingEvent = { type: "pause" };
const next: ReadingEvent = { type: "next" };
const back: ReadingEvent = { type: "back" };
const readAgain: ReadingEvent = { type: "read-again" };
const waitDone: ReadingEvent = { type: "wait-done" };
const hidden: ReadingEvent = { type: "hidden" };
const done = (id: number): ReadingEvent => ({ type: "turn-done", id });
const ended = (take: number): ReadingEvent => ({ type: "voice-ended", take });
const failed = (take: number): ReadingEvent => ({ type: "voice-failed", take });
const refused = (take: number): ReadingEvent => ({ type: "voice-refused", take });

/** Page 1 with its voice sounding: turn 1 is done, take 1. */
const listening: ReadingEvent[] = [readToMe, done(1)];
/** Page 1, reading to oneself: turn 1 is done. */
const looking: ReadingEvent[] = [readMyself, done(1)];
/** The end, reached by hand: turn 4 is done. */
const atTheEnd: ReadingEvent[] = [...looking, next, done(2), next, done(3), next, done(4)];

const same = (rules: ReadingRules, before: ReadingEvent[], event: ReadingEvent) => {
  const state = play(rules, ...before);
  expect(nextReading(state, event, rules)).toBe(state);
};

describe("nextReading", () => {
  it("turns to page 1 on Read to me and plays once the turn is done", () => {
    expect(play(manual, readToMe)).toMatchObject({
      place: 1,
      turn: { id: 1, from: 0, to: 1 },
      reading: true,
      voice: "idle",
    });
    expect(play(manual, ...listening)).toMatchObject({ turn: null, voice: "playing", take: 1 });
  });

  it("turns to page 1 in silence on I will read it myself", () => {
    expect(play(manual, readMyself)).toMatchObject({ place: 1, reading: false });
    expect(play(manual, ...looking)).toMatchObject({ turn: null, voice: "idle", reading: false });
  });

  it("ignores what means nothing at the cover, away from the end, and at the end", () => {
    for (const event of [next, back, pause, readAgain]) same(manual, [], event);
    same(manual, looking, readAgain);
    same(manual, looking, readMyself);
    same(manual, listening, readMyself);
    same(manual, atTheEnd, readMyself);
    same(manual, atTheEnd, readToMe);
  });

  it("starts reading from a page, and the next page then reads itself", () => {
    expect(play(manual, ...looking, readToMe)).toMatchObject({ voice: "playing", take: 1, reading: true });
    expect(play(manual, ...looking, readToMe, next, done(2))).toMatchObject({ place: 2, voice: "playing", take: 2 });
  });

  it("waits for the child when a voice ends and auto page turn is off", () => {
    const state = play(manual, ...listening, ended(1));

    expect(state).toMatchObject({ voice: "ended", waiting: false, reading: true });
    expect(saysPause(state)).toBe(false);
    expect(callsForNext(state)).toBe(true);
    expect(play(manual, ...listening, ended(1), readToMe)).toMatchObject({ voice: "playing", take: 2 });
  });

  it("waits, then turns by itself, when auto page turn is on", () => {
    const state = play(auto, ...listening, ended(1));

    expect(state.waiting).toBe(true);
    expect(saysPause(state)).toBe(true);
    expect(play(auto, ...listening, ended(1), waitDone)).toMatchObject({
      place: 2,
      turn: { id: 2, from: 1, to: 2 },
      waiting: false,
    });
    expect(play(auto, ...listening, ended(1), waitDone, done(2))).toMatchObject({ voice: "playing", take: 2 });
  });

  it("stops at the end when the last page turns by itself", () => {
    const last: ReadingEvent[] = [...listening, ended(1), waitDone, done(2), ended(2), waitDone, done(3), ended(3)];

    expect(play(auto, ...last, waitDone)).toMatchObject({ place: 4, reading: false });
    expect(play(auto, ...last, waitDone, done(4))).toMatchObject({ turn: null, voice: "idle", take: 3 });
  });

  it("cancels the turn when paused during the wait", () => {
    const paused: ReadingEvent[] = [...listening, ended(1), pause];

    expect(play(auto, ...paused)).toMatchObject({ waiting: false, reading: false });
    same(auto, paused, waitDone);
  });

  it("reads the page again on Read to me after a pause during the wait", () => {
    expect(play(auto, ...listening, ended(1), pause, readToMe)).toMatchObject({
      voice: "playing",
      take: 2,
      reading: true,
      waiting: false,
    });
  });

  it("pauses, and carries on with the same take", () => {
    expect(play(manual, ...listening, pause)).toMatchObject({ voice: "paused", reading: false });
    expect(play(manual, ...listening, pause, readToMe)).toMatchObject({ voice: "playing", take: 1, reading: true });
  });

  it("forgets the place when a paused page is turned", () => {
    expect(play(manual, ...listening, pause, next)).toMatchObject({ voice: "idle", reading: false });
    expect(play(manual, ...listening, pause, next, done(2))).toMatchObject({ voice: "idle", take: 1 });
    expect(play(manual, ...listening, pause, next, done(2), readToMe)).toMatchObject({ voice: "playing", take: 2 });
  });

  it("stops the old voice as soon as the page turns", () => {
    expect(play(manual, ...listening, next)).toMatchObject({ voice: "idle", turn: { id: 2 } });
  });

  it("makes one turn when Next is pressed four times quickly", () => {
    const state = play(manual, ...looking, next);

    expect(state).toMatchObject({ place: 2, turns: 2 });
    for (let press = 0; press < 3; press++) expect(nextReading(state, next, manual)).toBe(state);
  });

  it("ignores Back and Read again during a turn", () => {
    same(manual, [...looking, next], back);
    same(manual, atTheEnd.slice(0, -1), readAgain);
    same(manual, [...looking, back], readToMe);
    same(manual, [...looking, back], readMyself);
  });

  it("ignores the end of a turn that is not the one playing", () => {
    same(manual, [...looking, next], done(1));
    same(manual, looking, done(1));
  });

  it("takes Pause and Read to me during a turn", () => {
    expect(play(manual, ...listening, next, pause)).toMatchObject({ reading: false, turn: { id: 2 } });
    expect(play(manual, ...listening, next, pause, done(2))).toMatchObject({ voice: "idle" });
    expect(play(manual, ...looking, next, readToMe)).toMatchObject({ reading: true, voice: "idle" });
    expect(play(manual, ...looking, next, readToMe, done(2))).toMatchObject({ voice: "playing", take: 1 });
  });

  it("ignores a voice that is no longer the one sounding", () => {
    same(manual, [...listening, next], ended(1));
    for (const event of [ended(1), failed(1), refused(1)]) same(manual, [...listening, ended(1), readToMe], event);
    same(manual, [...listening, pause], ended(1));
  });

  it("stays on a page with no voice and reads the one after", () => {
    const silent: ReadingEvent[] = [...listening, next, done(2)];
    const state = play(gap, ...silent);

    expect(state).toMatchObject({ place: 2, voice: "idle", waiting: false, reading: true });
    expect(pageHasVoice(state, gap)).toBe(false);
    same(gap, silent, readToMe);
    expect(play(gap, ...silent, next, done(3))).toMatchObject({ place: 3, voice: "playing", take: 2 });
  });

  it("treats a voice that will not load as one that ended, and does not turn", () => {
    const state = play(auto, ...listening, failed(1));

    expect(state).toMatchObject({ voice: "failed", reading: true, waiting: false });
    expect(callsForNext(state)).toBe(true);
    expect(play(auto, ...listening, failed(1), readToMe)).toMatchObject({ voice: "playing", take: 2 });
    expect(play(auto, ...listening, failed(1), next, done(2))).toMatchObject({ voice: "playing", take: 2 });
  });

  it("turns reading off when the browser refuses to play", () => {
    expect(play(manual, ...listening, refused(1))).toMatchObject({ voice: "failed", reading: false });
    expect(play(manual, ...listening, refused(1), next, done(2))).toMatchObject({ voice: "idle", take: 1 });
  });

  it("goes quiet when the window is hidden", () => {
    expect(play(manual, ...listening, hidden)).toMatchObject({ voice: "paused", reading: false });
    expect(play(auto, ...listening, ended(1), hidden)).toMatchObject({ waiting: false, reading: false });
    expect(play(manual, ...listening, next, hidden, done(2))).toMatchObject({ voice: "idle", reading: false });
    same(manual, looking, hidden);
  });

  it("goes back and forth between the cover, the pages, and the end", () => {
    expect(play(manual, ...listening, back)).toMatchObject({ place: 0, turn: { from: 1, to: 0 }, reading: false });
    expect(play(manual, ...atTheEnd)).toMatchObject({ place: 4, turn: null });
    same(manual, atTheEnd, next);
    expect(play(manual, ...atTheEnd, back)).toMatchObject({ place: 3 });
    expect(play(manual, ...atTheEnd, back, done(5))).toMatchObject({ voice: "idle", reading: false });
    expect(play(manual, ...atTheEnd, readAgain)).toMatchObject({ place: 0, turn: { from: 4, to: 0 } });
  });

  it("reads the page before from its start on Back", () => {
    const third: ReadingEvent[] = [...listening, next, done(2), next, done(3)];

    expect(play(manual, ...third, back)).toMatchObject({ place: 2, voice: "idle", reading: true });
    expect(play(manual, ...third, back, done(4))).toMatchObject({ voice: "playing", take: 4 });
  });
});

describe("what the screen asks", () => {
  it("has no page voice at the cover or the end", () => {
    expect(pageHasVoice(play(manual), manual)).toBe(false);
    expect(pageHasVoice(play(manual, ...atTheEnd), manual)).toBe(false);
    expect(pageHasVoice(play(manual, ...looking), manual)).toBe(true);
  });

  it("says Pause while a turn plays with reading on", () => {
    expect(saysPause(play(manual, readToMe))).toBe(true);
    expect(saysPause(play(manual, readMyself))).toBe(false);
  });

  it("does not call for Next during a turn", () => {
    expect(callsForNext(play(manual, ...listening, ended(1), next))).toBe(false);
  });
});
