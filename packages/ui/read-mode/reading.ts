/** The rules of the reading: a state and an event in, the next state out. */

export type VoiceState = "idle" | "playing" | "paused" | "ended" | "failed";

export type ReadingRules = {
  /** One per story page: whether it has a voice. Page 1 is voices[0]. */
  voices: readonly boolean[];
  autoPageTurn: boolean;
};

export type ReadingState = {
  /** 0 the cover, 1 to n the pages, n + 1 the end. While a turn plays, the place being arrived at. */
  place: number;
  turn: { id: number; from: number; to: number } | null;
  /** How many turns there have been: the next turn's id is one more. */
  turns: number;
  /** Read to me is on for the book, whether or not a voice is sounding. */
  reading: boolean;
  /** The voice of the page at `place`. */
  voice: VoiceState;
  /** Goes up each time a voice starts from its beginning. An event about an older take is ignored. */
  take: number;
  /** The wait before the page turns by itself. */
  waiting: boolean;
};

export type ReadingEvent =
  | { type: "read-to-me" }
  | { type: "read-myself" }
  | { type: "pause" }
  | { type: "next" }
  | { type: "back" }
  | { type: "read-again" }
  | { type: "turn-done"; id: number }
  | { type: "voice-ended"; take: number }
  | { type: "voice-failed"; take: number }
  | { type: "voice-refused"; take: number }
  | { type: "wait-done" }
  | { type: "hidden" };

export const AT_THE_COVER: ReadingState = {
  place: 0,
  turn: null,
  turns: 0,
  reading: false,
  voice: "idle",
  take: 0,
  waiting: false,
};

/** An event that means nothing here returns the state it was given. */
export function nextReading(state: ReadingState, event: ReadingEvent, rules: ReadingRules): ReadingState {
  const last = rules.voices.length;
  const end = last + 1;
  const onAPage = state.place >= 1 && state.place <= last;

  switch (event.type) {
    case "read-to-me":
      if (state.place === 0) return state.turn ? state : turnTo(state, 1, true, rules);
      if (!onAPage) return state;
      // The voice starts when the turn is done.
      if (state.turn) return state.reading ? state : { ...state, reading: true };
      if (!pageHasVoice(state, rules) || state.voice === "playing") return state;
      if (state.voice === "paused") return { ...state, reading: true, voice: "playing" };
      return startVoice({ ...state, reading: true, waiting: false });

    case "read-myself":
      return state.place === 0 && !state.turn ? turnTo(state, 1, false, rules) : state;

    case "pause":
    case "hidden":
      if (!state.reading && !state.waiting && state.voice !== "playing") return state;
      return {
        ...state,
        reading: false,
        waiting: false,
        voice: state.voice === "playing" ? "paused" : state.voice,
      };

    case "next":
      if (state.turn || state.place === 0 || state.place === end) return state;
      return turnTo(state, state.place + 1, state.reading, rules);

    case "back":
      if (state.turn || state.place === 0) return state;
      return turnTo(state, state.place - 1, state.reading, rules);

    case "read-again":
      return !state.turn && state.place === end ? turnTo(state, 0, false, rules) : state;

    case "turn-done": {
      if (state.turn?.id !== event.id) return state;
      const arrived = { ...state, turn: null };
      return arrived.reading && pageHasVoice(arrived, rules) ? startVoice(arrived) : arrived;
    }

    case "voice-ended":
    case "voice-failed":
    case "voice-refused":
      // A turn leaves the voice idle, so the old page's events stop here.
      if (state.voice !== "playing" || state.take !== event.take) return state;
      if (event.type === "voice-ended") return { ...state, voice: "ended", waiting: rules.autoPageTurn };
      return { ...state, voice: "failed", reading: event.type === "voice-failed" };

    case "wait-done":
      return state.waiting ? turnTo(state, state.place + 1, state.reading, rules) : state;
  }
}

export function pageHasVoice(state: ReadingState, rules: ReadingRules): boolean {
  return rules.voices[state.place - 1] === true;
}

export function saysPause(state: ReadingState): boolean {
  return state.reading && (state.turn !== null || state.voice === "playing" || state.waiting);
}

export function callsForNext(state: ReadingState): boolean {
  return state.turn === null && (state.voice === "ended" || state.voice === "failed");
}

/** Reading goes off at the cover and at the end. The place in the old voice is forgotten. */
function turnTo(state: ReadingState, to: number, reading: boolean, rules: ReadingRules): ReadingState {
  const id = state.turns + 1;
  return {
    ...state,
    place: to,
    turn: { id, from: state.place, to },
    turns: id,
    reading: reading && to >= 1 && to <= rules.voices.length,
    voice: "idle",
    waiting: false,
  };
}

function startVoice(state: ReadingState): ReadingState {
  return { ...state, voice: "playing", take: state.take + 1 };
}
