/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { redirect } from "next/navigation";
import { startTransition, useState } from "react";
import { Boundary } from "@/testing/boundary";
import { useAsk } from "./use-ask";

const lost = { status: "error" };
const caught = vi.fn();

/** A page that asks, beside a place to go. */
function show() {
  const { result, unmount } = renderHook(() => ({ ask: useAsk(), place: useState("here") }), {
    wrapper: ({ children }) => <Boundary caught={caught}>{children}</Boundary>,
  });
  const { ask } = result.current;
  return { ask, unmount, page: result };
}

beforeEach(() => {
  caught.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("asking the server", () => {
  it("gives the answer", async () => {
    const { ask } = show();
    expect(await ask(async () => ({ status: "saved" }), lost)).toEqual({ status: "saved" });
  });

  it("gives the other answer when none came back", async () => {
    const { ask } = show();
    const answer = ask(() => Promise.reject(new TypeError("Failed to fetch")), lost);

    expect(await answer).toBe(lost);
    expect(caught).not.toHaveBeenCalled();
  });

  it("hands a redirect to Next, and answers null", async () => {
    const { ask } = show();
    const answer = await act(() => ask(async () => redirect("/sign-in"), lost));

    expect(answer).toBeNull();
    expect(caught).toHaveBeenCalledOnce();
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining("/sign-in") });
  });

  it("does not hold up a navigation, which is a transition too", async () => {
    const { ask, page } = show();
    let answer!: (value: typeof lost) => void;
    const asked = ask(() => new Promise<typeof lost>((resolve) => (answer = resolve)), lost);
    await act(async () => startTransition(() => page.current.place[1]("elsewhere")));

    expect(page.current.place[0]).toBe("elsewhere");
    answer(lost);
    await asked;
  });

  it("does nothing with a redirect once the page was left", async () => {
    const { ask, unmount } = show();
    const reported = vi.fn();
    window.addEventListener("error", reported);
    unmount();

    expect(await ask(async () => redirect("/sign-in"), lost)).toBeNull();
    expect(caught).not.toHaveBeenCalled();
    expect(reported).not.toHaveBeenCalled();
    window.removeEventListener("error", reported);
  });
});
