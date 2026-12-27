/** @vitest-environment jsdom */
import { act, cleanup, configure, renderHook } from "@testing-library/react";
import { redirect } from "next/navigation";
import type { DraftChoices } from "@/lib/create-state";
import type { SaveAnswer } from "@/server/drafts";
import { useDraftSaver } from "./use-draft-saver";

type Sent = { bookId: string | null; choices: DraftChoices };
const saveDraft = vi.fn<(input: Sent) => Promise<SaveAnswer>>();
vi.mock("@/server/create-actions", () => ({ saveDraft: (input: Sent) => saveDraft(input) }));

const id = "0b1f4a52-7b1e-4f0e-9a3d-2f7c1d9e5a10";
const first: DraftChoices = {
  kind: "bible",
  idea: "the lost sheep",
  storyPlan: "A shepherd looks for one sheep.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "6-8",
  pageCount: 6,
  styleId: "watercolor" as DraftChoices["styleId"],
};
const typed = (storyPlan: string): DraftChoices => ({ ...first, storyPlan });
const saved: SaveAnswer = { status: "saved", bookId: id };

/** A new copy each time, as the screen makes one on every render. */
const open = (choices: DraftChoices | null, draft: { id: string; choices: DraftChoices } | null = null) => {
  const hook = renderHook((given: DraftChoices | null) => useDraftSaver({ choices: given && { ...given }, draft }), {
    initialProps: choices,
  });
  return { ...hook, change: (next: DraftChoices | null) => hook.rerender(next) };
};
const openDraft = () => open(first, { id, choices: first });

/** Lets answers land, and the short steps after them, but no typing pause. */
const settle = () => act(() => vi.advanceTimersByTimeAsync(5));
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** Holds the next save until it is answered. */
function slowSave() {
  let answer!: (answer: SaveAnswer) => void;
  let fail!: (error: unknown) => void;
  saveDraft.mockImplementationOnce(
    () =>
      new Promise((resolve, reject) => {
        answer = resolve;
        fail = reject;
      }),
  );
  return {
    answer: async (given: SaveAnswer = saved) => {
      answer(given);
      await settle();
    },
    fail: async (error: unknown) => {
      fail(error);
      await settle();
    },
  };
}
const sent = () => saveDraft.mock.calls.map(([input]) => input);
const lastSent = () => sent().at(-1);

const hide = () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
};
const closingWarns = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

let replaceState: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  saveDraft.mockReset().mockResolvedValue(saved);
  replaceState = vi.spyOn(window.history, "replaceState");
});
afterEach(() => {
  cleanup();
  configure({ reactStrictMode: false });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("the first save", () => {
  it("goes as soon as there is a plan, and the address then names the draft, once", async () => {
    const { result, change } = open(null);
    await pass(5000);
    expect(saveDraft).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ bookId: null, state: "idle" });

    const save = slowSave();
    change(first);
    expect(sent()).toEqual([{ bookId: null, choices: first }]);
    expect(result.current.state).toBe("saving");
    await save.answer();

    expect(result.current).toMatchObject({ bookId: id, state: "saved" });
    change({ ...first, pageCount: 10 });
    await settle();
    expect(lastSent()?.bookId).toBe(id);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, "", `/create?book=${id}`);
  });

  it("makes one book when the grown-up types on meanwhile, and the last words win", async () => {
    const save = slowSave();
    const { change, result } = open(first);
    change(typed("One"));
    await pass(1000);
    change(typed("One two"));
    await pass(1000);
    expect(saveDraft).toHaveBeenCalledTimes(1);

    await save.answer();

    expect(sent()).toEqual([
      { bookId: null, choices: first },
      { bookId: id, choices: typed("One two") },
    ]);
    expect(result.current.state).toBe("saved");
  });

  it("changes the address in a task of its own, clear of the saves on both sides", async () => {
    // Next's router loses an action that is sent in the same task as an address change.
    const save = slowSave();
    const { change } = open(first);
    change({ ...first, pageCount: 10 });
    const order: string[] = [];
    const taskEnds = (name: string) => setTimeout(() => order.push(`end of ${name}`), 0);
    replaceState.mockImplementation(() => {
      order.push("address");
      taskEnds("address");
    });
    saveDraft.mockImplementationOnce(async () => {
      order.push("next save");
      return saved;
    });
    taskEnds("first save");
    await save.answer();

    expect(order).toEqual(["end of first save", "address", "end of address", "next save"]);
  });

  it("leaves the address alone when the page was left meanwhile", async () => {
    const save = slowSave();
    const { unmount } = open(first);
    unmount();
    await save.answer();

    expect(replaceState).not.toHaveBeenCalled();
  });

  it("is made once in React's strict mode", async () => {
    configure({ reactStrictMode: true });
    const { result, change } = open(first);
    await settle();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ bookId: id, state: "saved" });

    change(typed("More"));
    await pass(1000);
    expect(lastSent()).toEqual({ bookId: id, choices: typed("More") });
  });
});

describe("later saves", () => {
  it("saves nothing for an opened draft that was not changed", async () => {
    const { result, change } = openDraft();
    change({ ...first });
    act(() => result.current.flush());
    await pass(5000);

    expect(saveDraft).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ bookId: id, state: "idle" });
  });

  it.each(["idea", "storyPlan"] as const)("waits a second after the last key in %s", async (field) => {
    const { result, change } = openDraft();
    change({ ...first, [field]: "a" });
    await pass(999);
    change({ ...first, [field]: "ab" });
    await pass(999);
    expect(saveDraft).not.toHaveBeenCalled();
    expect(result.current.state).toBe("waiting");

    await pass(1);
    expect(sent()).toEqual([{ bookId: id, choices: { ...first, [field]: "ab" } }]);
    expect(result.current.state).toBe("saved");
  });

  it.each([{ ageBand: "3-5" }, { pageCount: 10 }, { styleId: "other" }, { scriptureRef: "Luke 15:3" }, { value: "x" }])(
    "sends %o at once, with the words that waited",
    async (change) => {
      const hook = openDraft();
      hook.change(typed("Waiting"));
      const next = { ...typed("Waiting"), ...change } as DraftChoices;
      hook.change(next);

      expect(sent()).toEqual([{ bookId: id, choices: next }]);
      await pass(5000);
      expect(saveDraft).toHaveBeenCalledTimes(1);
    },
  );

  it("flushes waiting words now, and nothing when there are none", async () => {
    const { result, change } = openDraft();
    change(typed("Now"));
    act(() => result.current.flush());
    expect(saveDraft).toHaveBeenCalledTimes(1);

    await pass(5000);
    act(() => result.current.flush());
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it("does not save words that were typed and taken back", async () => {
    const { result, change } = openDraft();
    change(typed("Oops"));
    change(first);
    await pass(5000);

    expect(saveDraft).not.toHaveBeenCalled();
    expect(result.current.state).toBe("saved");
  });

  it("sends one save at a time, and a choice taken back during a save is saved too", async () => {
    const { change, result } = openDraft();
    const save = slowSave();
    change({ ...first, pageCount: 10 });
    change({ ...first, ageBand: "3-5" });
    change(first);
    act(() => result.current.flush());
    expect(saveDraft).toHaveBeenCalledTimes(1);

    await save.answer();
    expect(sent().map(({ choices }) => choices)).toEqual([{ ...first, pageCount: 10 }, first]);
  });

  it("keeps the typing pause of words typed just before a save lands", async () => {
    const { change, result } = openDraft();
    const save = slowSave();
    change({ ...first, pageCount: 10 });
    change({ ...typed("Mid wo"), pageCount: 10 });
    await save.answer();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe("waiting");

    await pass(1000);
    expect(lastSent()?.choices.storyPlan).toBe("Mid wo");
  });
});

describe("when the plan goes away", () => {
  it("sends the words that waited, and nothing after", async () => {
    const { change, result } = openDraft();
    change(typed("Last words"));
    change(null);
    expect(sent()).toEqual([{ bookId: id, choices: typed("Last words") }]);

    await pass(5000);
    act(() => result.current.flush());
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the same plan comes back, and a new one at once", async () => {
    const { change } = openDraft();
    change(null);
    change(first);
    await pass(5000);
    expect(saveDraft).not.toHaveBeenCalled();

    change(null);
    change(typed("Another version"));
    expect(sent()).toEqual([{ bookId: id, choices: typed("Another version") }]);
  });

  it("tries failed words once more, not again and again", async () => {
    saveDraft.mockResolvedValue({ status: "error" });
    const { change, result } = openDraft();
    change(typed("Last words"));
    await pass(5000);
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe("failed");

    change(null);
    await settle();
    expect(saveDraft).toHaveBeenCalledTimes(2);
    await pass(5000);
    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(result.current.state).toBe("failed");
  });
});

describe("a save that does not land", () => {
  const fails: [string, () => void, string][] = [
    ["an error", () => saveDraft.mockResolvedValueOnce({ status: "error" }), "failed"],
    ["a throw", () => saveDraft.mockRejectedValueOnce(new Error("offline")), "failed"],
    ["a passage not found", () => saveDraft.mockResolvedValueOnce({ status: "no_passage" }), "no_passage"],
  ];

  it.each(fails)("says so after %s, and flush tries again", async (_name, fail, state) => {
    fail();
    const { result, change } = openDraft();
    change({ ...first, pageCount: 10 });
    await pass(5000);
    expect(result.current.state).toBe(state);
    expect(saveDraft).toHaveBeenCalledTimes(1);

    act(() => result.current.flush());
    await settle();
    expect(result.current.state).toBe("saved");
    expect(lastSent()?.choices.pageCount).toBe(10);
  });

  it.each(fails)("after %s, still says so while typing, and the next change tries again", async (_name, fail, state) => {
    fail();
    const { result, change } = openDraft();
    change({ ...first, pageCount: 10 });
    await settle();
    change({ ...typed("More"), pageCount: 10 });
    expect(result.current.state).toBe(state);

    await pass(1000);
    expect(lastSent()?.choices).toEqual({ ...typed("More"), pageCount: 10 });
    expect(result.current.state).toBe("saved");
  });

  it("saves again when the change is taken back, since a lost answer may have been a save", async () => {
    saveDraft.mockRejectedValueOnce(new Error("offline"));
    const { change } = openDraft();
    change({ ...first, pageCount: 10 });
    await settle();
    change(first);

    expect(lastSent()).toEqual({ bookId: id, choices: first });
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });

  it.each(["started", "gone"] as const)("never sends again once the draft is %s", async (status) => {
    saveDraft.mockResolvedValueOnce({ status, bookId: id } as SaveAnswer);
    const { result, change, unmount } = openDraft();
    change({ ...first, pageCount: 10 });
    change(typed("During"));
    await settle();
    change({ ...first, ageBand: "3-5" });
    act(() => result.current.flush());
    await act(async () => void (await result.current.hold()));
    act(() => result.current.release());
    await pass(5000);

    expect(result.current.state).toBe(status);
    expect(closingWarns()).toBe(false);
    unmount();
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it("passes a redirect on, and sends nothing after it", async () => {
    const { result, change, unmount } = openDraft();
    const save = slowSave();
    change({ ...first, pageCount: 10 });
    const held = result.current.hold();
    const passedOn = expect(held).rejects.toThrow("NEXT_REDIRECT");
    let away: unknown;
    try {
      redirect("/sign-in");
    } catch (error) {
      away = error;
    }
    await save.fail(away);
    await passedOn;

    unmount();
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });
});

describe("leaving", () => {
  it("saves waiting words when the app goes to the background", () => {
    const { change } = openDraft();
    change(typed("Going"));
    act(hide);
    expect(sent()).toEqual([{ bookId: id, choices: typed("Going") }]);
  });

  it("saves waiting words when the page is left for another", () => {
    const { change, unmount } = openDraft();
    change(typed("Going"));
    unmount();
    expect(sent()).toEqual([{ bookId: id, choices: typed("Going") }]);
  });

  it("warns before the tab is closed only while something is unsaved", async () => {
    const { change, unmount } = openDraft();
    expect(closingWarns()).toBe(false);
    change(typed("Waiting"));
    expect(closingWarns()).toBe(true);

    const save = slowSave();
    await pass(1000);
    expect(closingWarns()).toBe(true);
    await save.answer({ status: "error" });
    expect(closingWarns()).toBe(true);

    change(typed("Again"));
    await pass(1000);
    expect(closingWarns()).toBe(false);
    unmount();
  });
});

describe("holding", () => {
  /** Holds, and gives back what it resolved to once it has. */
  const hold = (hook: ReturnType<typeof open>) => {
    const seen: { id?: string | null } = {};
    void hook.result.current.hold().then((given) => (seen.id = given));
    return seen;
  };

  it("waits for the save on its way, and sends nothing until release", async () => {
    const hook = openDraft();
    const save = slowSave();
    hook.change({ ...first, pageCount: 10 });
    hook.change({ ...first, ageBand: "3-5" });
    const held = hold(hook);
    await settle();
    expect(held).toEqual({});

    await save.answer();
    expect(held.id).toBe(id);
    hook.change(typed("Meanwhile"));
    act(() => hook.result.current.flush());
    await pass(5000);
    expect(saveDraft).toHaveBeenCalledTimes(1);

    act(() => hook.result.current.release());
    expect(lastSent()).toEqual({ bookId: id, choices: typed("Meanwhile") });
    await settle();
    expect(hook.result.current.state).toBe("saved");
  });

  it("sends nothing on release when nothing changed", async () => {
    const hook = openDraft();
    hold(hook);
    await settle();
    act(() => hook.result.current.release());
    await pass(5000);
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("saves over what the start may have saved, when a change is taken back meanwhile", async () => {
    const hook = openDraft();
    hook.change(typed("Sent with the start"));
    hold(hook);
    await settle();
    hook.change(first);
    act(() => hook.result.current.release());
    expect(sent()).toEqual([{ bookId: id, choices: first }]);
    await settle();
  });

  it("makes the first save when none was made, once, for two holds too", async () => {
    saveDraft.mockResolvedValueOnce({ status: "error" });
    const hook = open(first);
    await settle();
    const save = slowSave();
    const [one, two] = [hold(hook), hold(hook)];
    await settle();
    expect(saveDraft).toHaveBeenCalledTimes(2);
    await save.answer();
    expect([one.id, two.id]).toEqual([id, id]);
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });

  it("gives null when the first save fails, or there is nothing to save", async () => {
    saveDraft.mockResolvedValue({ status: "error" });
    const hook = open(null);
    const nothing = hold(hook);
    await settle();
    expect(nothing.id).toBeNull();
    act(() => hook.result.current.release());

    hook.change(first);
    await settle();
    const failed = hold(hook);
    await settle();
    expect(failed.id).toBeNull();
    expect(hook.result.current.state).toBe("failed");
  });
});
