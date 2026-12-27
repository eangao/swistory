/** @vitest-environment jsdom */
import { cleanup, configure, renderHook } from "@testing-library/react";
import { useState } from "react";
import type { StoryKind } from "@swistory/shared/db/values";
import { useKeptIdea } from "./use-kept-idea";

const KEY = "swistory:create-idea";
const DRAFT_KEY = `${KEY}:draft-a`;
const kept = (key = KEY) => JSON.parse(sessionStorage.getItem(key) ?? "null") as unknown;
const keep = (value: unknown, key = KEY) => sessionStorage.setItem(key, JSON.stringify(value));

type Idea = { kind: StoryKind; idea: string };
const onFound = vi.fn<(found: Idea) => void>();
const nothing: Idea & { bookId: string | null; keep: boolean } = { bookId: null, kind: "bible", idea: "", keep: true };
const open = (props = nothing) =>
  renderHook((given: typeof nothing) => useKeptIdea({ ...given, onFound }), { initialProps: props });

beforeEach(() => {
  sessionStorage.clear();
  onFound.mockReset();
});
afterEach(() => {
  cleanup();
  configure({ reactStrictMode: false });
  vi.restoreAllMocks();
});

describe("the idea a reload would lose", () => {
  it("is kept as it is typed, and dropped when it is emptied, saved, or the page is left", () => {
    const { rerender, unmount } = open();
    expect(kept()).toBeNull();
    rerender({ ...nothing, idea: "a sheep" });
    expect(kept()).toEqual({ kind: "bible", idea: "a sheep" });
    rerender({ ...nothing, kind: "character", idea: "a sheep" });
    expect(kept()).toEqual({ kind: "character", idea: "a sheep" });

    rerender(nothing);
    expect(kept()).toBeNull();
    rerender({ ...nothing, idea: "a sheep" });
    rerender({ ...nothing, idea: "a sheep", keep: false });
    expect(kept()).toBeNull();

    rerender({ ...nothing, idea: "a sheep" });
    unmount();
    expect(kept()).toBeNull();
  });

  it("is given back once after a reload", () => {
    keep({ kind: "character", idea: "sharing toys" });
    const { rerender } = open();
    rerender({ ...nothing, kind: "character", idea: "sharing toys" });

    expect(onFound.mock.calls).toEqual([[{ kind: "character", idea: "sharing toys" }]]);
    expect(kept()).toEqual({ kind: "character", idea: "sharing toys" });
  });

  it("is given back once in React's strict mode, and stays kept", () => {
    configure({ reactStrictMode: true });
    keep({ kind: "character", idea: "sharing toys" });
    const { result } = renderHook(() => {
      const [held, setHeld] = useState<Idea>({ kind: "bible", idea: "" });
      useKeptIdea({
        ...held,
        bookId: null,
        keep: true,
        onFound: (found) => {
          onFound(found);
          setHeld(found);
        },
      });
      return held;
    });

    expect(onFound).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ kind: "character", idea: "sharing toys" });
    expect(kept()).toEqual({ kind: "character", idea: "sharing toys" });
  });

  it("is given back to its own draft, though a plan stands when it opens", () => {
    keep({ kind: "character", idea: "sharing toys" }, DRAFT_KEY);
    open({ bookId: "draft-a", kind: "bible", idea: "the saved idea", keep: false });

    expect(onFound.mock.calls).toEqual([[{ kind: "character", idea: "sharing toys" }]]);
  });

  it("is never put into another draft or a new story", () => {
    keep({ kind: "bible", idea: "a new story" });
    keep({ kind: "bible", idea: "draft a" }, DRAFT_KEY);
    open({ bookId: "draft-b", kind: "bible", idea: "the saved idea", keep: false });
    expect(onFound).not.toHaveBeenCalled();
    cleanup();

    open();
    expect(onFound.mock.calls).toEqual([[{ kind: "bible", idea: "a new story" }]]);
    expect(kept(DRAFT_KEY)).toEqual({ kind: "bible", idea: "draft a" });
  });

  it("goes along when the new story becomes a draft", () => {
    const { rerender } = open({ ...nothing, idea: "a sheep" });
    rerender({ ...nothing, idea: "a sheep", bookId: "draft-a" });

    expect(kept()).toBeNull();
    expect(kept(DRAFT_KEY)).toEqual({ kind: "bible", idea: "a sheep" });
    expect(onFound).not.toHaveBeenCalled();
  });

  it.each(["{", "null", '"words"', '{"kind":"poem","idea":"x"}', '{"kind":"bible","idea":" "}', '{"kind":"bible"}'])(
    "ignores nonsense: %s",
    (text) => {
      sessionStorage.setItem(KEY, text);
      open();
      expect(onFound).not.toHaveBeenCalled();
    },
  );

  it("does without a storage that throws", () => {
    const refuse = () => {
      throw new Error("SecurityError");
    };
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(refuse);
    const { rerender, unmount } = open();
    rerender({ ...nothing, idea: "a sheep" });
    unmount();
    expect(onFound).not.toHaveBeenCalled();
  });
});
