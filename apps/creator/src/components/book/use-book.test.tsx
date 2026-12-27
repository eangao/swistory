/** @vitest-environment jsdom */
import { act, cleanup, configure, render, renderHook, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import type { BookShown } from "@/lib/book-shown";
import { Boundary } from "@/testing/boundary";
import { BOOK_ID, bookInMaking, fileAt, shownBook } from "@/testing/shown";
import { useBook } from "./use-book";

const readBook = vi.fn();
const drawCover = vi.fn();
vi.mock("@/server/book-actions", () => ({ readBook: (input: unknown) => readBook(input) }));
vi.mock("@/server/book-edit-actions", () => ({ drawCover: (input: unknown) => drawCover(input) }));

const MINUTE = 60_000;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const answer = (shown: BookShown) => ({ status: "shown", shown });
const failed = { status: "error" };

/** An answer that comes when the test says. */
function later() {
  let give!: (value: unknown) => void;
  const promise = new Promise((resolve) => (give = resolve));
  return { promise, give: (value: unknown) => act(async () => give(value)) };
}

let isHidden = false;
const setHidden = (hidden: boolean) =>
  act(async () => {
    isHidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });

const show = (initial: BookShown) => renderHook(() => useBook(initial)).result;

beforeEach(() => {
  vi.useFakeTimers();
  isHidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => isHidden);
  readBook.mockReset().mockImplementation(async () => answer(bookInMaking()));
  drawCover.mockReset().mockResolvedValue({ status: "drawn" });
});
afterEach(() => {
  cleanup();
  configure({ reactStrictMode: false });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("reading the book again", () => {
  it("asks two seconds after each answer while a job is open, and stops when none is", async () => {
    const hook = show(bookInMaking());
    await wait(1999);
    expect(readBook).not.toHaveBeenCalled();
    await wait(1);
    expect(readBook).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });

    readBook.mockResolvedValue(answer(shownBook()));
    await wait(2000);
    expect(readBook).toHaveBeenCalledTimes(2);
    expect(hook.current.shown.book.state).toBe("in_review");
    await wait(10 * MINUTE);
    expect(readBook).toHaveBeenCalledTimes(2);
  });

  it("does not ask when nothing is open", async () => {
    show(shownBook());
    await wait(10 * MINUTE);
    expect(readBook).not.toHaveBeenCalled();
  });

  it("goes on for a book that is being made though its job was read as ended", async () => {
    show(bookInMaking({ making: { status: "stopped" } }));
    await wait(2000);
    expect(readBook).toHaveBeenCalledOnce();
  });

  it("waits for a slow answer before it counts the two seconds", async () => {
    const slow = later();
    readBook.mockReturnValueOnce(slow.promise);
    show(bookInMaking());
    await wait(20_000);
    expect(readBook).toHaveBeenCalledTimes(1);

    await slow.give(answer(bookInMaking()));
    await wait(1999);
    expect(readBook).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(readBook).toHaveBeenCalledTimes(2);
  });

  it("counts an answer that never comes as a failure, and asks again", async () => {
    const lost = later();
    readBook.mockReturnValueOnce(lost.promise);
    const hook = show(bookInMaking());
    await wait(2000 + 30_000 + 2000);
    expect(readBook).toHaveBeenCalledTimes(2);

    await lost.give(answer(shownBook({ book: { title: "Old" } })));
    expect(hook.current.shown.book.title).toBe("The Lost Sheep");
  });

  it("is quiet while the tab is hidden, and asks at once on coming back", async () => {
    show(bookInMaking());
    await setHidden(true);
    await wait(10 * MINUTE);
    expect(readBook).not.toHaveBeenCalled();

    await setHidden(false);
    expect(readBook).toHaveBeenCalledTimes(1);
    await wait(2000);
    expect(readBook).toHaveBeenCalledTimes(2);
  });

  it("never asks twice at once when a tab is hidden and shown again", async () => {
    const slow = later();
    readBook.mockReturnValueOnce(slow.promise);
    show(bookInMaking());
    await wait(2000);
    await setHidden(true);
    await setHidden(false);
    expect(readBook).toHaveBeenCalledTimes(1);

    await slow.give(answer(bookInMaking()));
    await wait(2000);
    expect(readBook).toHaveBeenCalledTimes(2);
  });

  it("on coming back with nothing open, reads only what is over 50 minutes old, with new addresses", async () => {
    readBook.mockImplementation(async () => answer(shownBook({ time: 2 })));
    const hook = show(shownBook({ time: 1 }));
    await setHidden(true);
    await wait(49 * MINUTE);
    await setHidden(false);
    expect(readBook).not.toHaveBeenCalled();

    await setHidden(true);
    await wait(3 * 60 * MINUTE);
    await setHidden(false);
    expect(readBook).toHaveBeenCalledTimes(1);
    expect(hook.current.shown.book.pages[0]!.picture!.url).toBe(fileAt("page-1", 2).url);
  });

  it("drops an answer older than a newer request", async () => {
    const poll = later();
    readBook.mockReturnValueOnce(poll.promise);
    const hook = show(bookInMaking());
    await wait(2000);
    readBook.mockResolvedValueOnce(answer(shownBook({ book: { title: "Newer" } })));
    await act(() => hook.current.refresh());
    await poll.give(answer(bookInMaking({ book: { title: "Older" } })));

    expect(hook.current.shown.book.title).toBe("Newer");
  });

  it("ends a refresh when the newest read is in", async () => {
    const [first, second] = [later(), later()];
    readBook.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const hook = show(shownBook());
    const ended = vi.fn();
    void hook.current.refresh().then(ended);
    void hook.current.refresh();
    await first.give(answer(shownBook()));
    expect(ended).not.toHaveBeenCalled();
    await second.give(answer(shownBook()));
    expect(ended).toHaveBeenCalledOnce();
  });

  it("stops at a redirect and leaves what is shown", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const caught = vi.fn();
    readBook.mockImplementation(async () => redirect("/books"));
    renderHook(() => useBook(bookInMaking()), {
      wrapper: ({ children }) => <Boundary caught={caught}>{children}</Boundary>,
    });
    await wait(2000);
    expect(caught).toHaveBeenCalledOnce();
    await wait(MINUTE);
    expect(readBook).toHaveBeenCalledTimes(1);
  });

  it("stops its timer and ignores a late answer once the screen is left", async () => {
    const slow = later();
    readBook.mockReturnValue(slow.promise);
    const { result, unmount } = renderHook(() => useBook(bookInMaking()));
    await wait(2000);
    unmount();
    await slow.give(answer(shownBook({ cover: { titled: null } })));
    await setHidden(true);
    await setHidden(false);
    await wait(MINUTE);

    expect(readBook).toHaveBeenCalledTimes(1);
    expect(drawCover).not.toHaveBeenCalled();
    expect(result.current.shown.book.state).toBe("making");
  });
});

describe("what a new read leaves alone", () => {
  it("keeps what it has when the page hands over another first book", async () => {
    const { result, rerender } = renderHook(({ initial }) => useBook(initial), {
      initialProps: { initial: bookInMaking({ time: 1 }) },
    });
    readBook.mockResolvedValue(answer(bookInMaking({ time: 2, book: { title: "Newer" } })));
    await wait(2000);
    rerender({ initial: bookInMaking({ time: 3, book: { title: "Older" } }) });

    expect(result.current.shown.book.title).toBe("Newer");
    expect(result.current.shown.book.pages[0]!.picture!.url).toBe(fileAt("page-1", 1).url);
    await wait(2000);
    expect(readBook).toHaveBeenCalledTimes(2);
  });

  it("leaves words typed in a child when a poll brings a newer book", async () => {
    function Screen() {
      const { shown } = useBook(first);
      return (
        <>
          <h1>{shown.book.title}</h1>
          <textarea aria-label="Words" defaultValue={shown.book.pages[0]!.text} />
        </>
      );
    }
    const first = bookInMaking();
    render(<Screen />);
    const box = screen.getByRole<HTMLTextAreaElement>("textbox");
    box.value = "Typed, not saved";
    box.focus();
    readBook.mockResolvedValue(answer(bookInMaking({ book: { title: "Newer" } })));
    await wait(2000);

    expect(screen.getByRole("heading")).toHaveTextContent("Newer");
    expect(screen.getByRole("textbox")).toBe(box);
    expect(box).toHaveValue("Typed, not saved");
    expect(box).toHaveFocus();
  });
});

describe("a picture that does not load", () => {
  it("gets one new address, and no more when it keeps failing", async () => {
    let time = 1;
    readBook.mockImplementation(async () => answer(shownBook({ time: ++time })));
    const hook = show(shownBook({ time }));
    await act(async () => hook.current.onPictureError("page-1"));

    expect(readBook).toHaveBeenCalledTimes(1);
    expect(hook.current.shown.book.pages[0]!.picture!.url).toBe(fileAt("page-1", 2).url);
    expect(hook.current.shown.book.pages[1]!.picture!.url).toBe(fileAt("page-2", 1).url);

    await act(async () => hook.current.onPictureError("page-1"));
    await wait(MINUTE);
    expect(readBook).toHaveBeenCalledTimes(1);
  });

  it("asks once for several that fail together", async () => {
    const slow = later();
    readBook.mockReturnValueOnce(slow.promise);
    const hook = show(shownBook());
    await act(async () => {
      hook.current.onPictureError("page-1");
      hook.current.onPictureError("page-2");
    });
    expect(readBook).toHaveBeenCalledTimes(1);

    await slow.give(answer(shownBook({ time: 2 })));
    expect(hook.current.shown.book.pages.map(({ picture }) => picture!.url)).toEqual([
      fileAt("page-1", 2).url,
      fileAt("page-2", 2).url,
    ]);
  });

  it("lets each one wait until the new addresses are here", async () => {
    const slow = later();
    readBook.mockReturnValueOnce(slow.promise);
    const hook = show(shownBook());
    const ended = vi.fn();
    await act(async () => {
      void hook.current.onPictureError("page-1").then(() => ended("page-1"));
      void hook.current.onPictureError("page-2").then(() => ended("page-2"));
    });
    expect(ended).not.toHaveBeenCalled();
    await act(async () => slow.give(answer(shownBook({ time: 2 }))));
    expect(ended.mock.calls).toEqual([["page-1"], ["page-2"]]);
  });

  it("may ask again once the new address has run out too", async () => {
    readBook.mockImplementation(async () => answer(shownBook()));
    const hook = show(shownBook());
    await act(async () => hook.current.onPictureError("page-1"));
    await wait(51 * MINUTE);
    await act(async () => hook.current.onPictureError("page-1"));
    expect(readBook).toHaveBeenCalledTimes(2);
  });
});

describe("when the server cannot be reached", () => {
  it("says so after three failures, goes on, and takes it back at the first answer", async () => {
    readBook.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(failed);
    const first = bookInMaking();
    const hook = show(first);
    await wait(4000);
    expect(hook.current.unreachable).toBe(false);
    await wait(2000);
    expect(hook.current.unreachable).toBe(true);
    expect(hook.current.shown).toEqual(first);

    readBook.mockResolvedValue(answer(bookInMaking()));
    await wait(2000);
    expect(readBook).toHaveBeenCalledTimes(4);
    expect(hook.current.unreachable).toBe(false);
  });

  it("tries a failed refresh again though nothing was open", async () => {
    readBook.mockResolvedValueOnce(failed).mockResolvedValue(answer(shownBook({ book: { title: "Newer" } })));
    const hook = show(shownBook());
    await act(() => hook.current.refresh());
    await wait(2000);

    expect(hook.current.shown.book.title).toBe("Newer");
    await wait(MINUTE);
    expect(readBook).toHaveBeenCalledTimes(2);
  });
});

describe("the title that is missing on the cover", () => {
  const untitled = (cover = {}) => shownBook({ cover: { titled: null, ...cover } });

  it.each([false, true])("is asked for once, then the book is read (strict mode: %s)", async (reactStrictMode) => {
    configure({ reactStrictMode });
    readBook.mockResolvedValue(answer(shownBook()));
    const slow = later();
    drawCover.mockReturnValue(slow.promise);
    const hook = show(untitled());
    await wait(0);
    expect(drawCover).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });
    expect(hook.current.title).toBe("drawing");

    await slow.give({ status: "drawn" });
    await wait(0);
    expect(readBook).toHaveBeenCalledTimes(1);
    expect(hook.current.title).toBe("idle");
    expect(hook.current.shown.book.cover.titled).not.toBeNull();
    expect(drawCover).toHaveBeenCalledTimes(1);
  });

  it("is drawn when a poll brings a finished book without it", async () => {
    show(bookInMaking());
    expect(drawCover).not.toHaveBeenCalled();
    readBook.mockResolvedValue(answer(untitled()));
    await wait(2000);
    expect(drawCover).toHaveBeenCalled();
  });

  it("is not tried again after a failure until asked", async () => {
    readBook.mockResolvedValue(answer(untitled()));
    drawCover.mockResolvedValue({ status: "error" });
    const hook = show(untitled());
    await wait(0);
    expect(hook.current.title).toBe("failed");
    await act(() => hook.current.refresh());
    await wait(MINUTE);
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(hook.current.title).toBe("failed");

    drawCover.mockResolvedValue({ status: "drawn" });
    readBook.mockResolvedValue(answer(shownBook()));
    await act(async () => hook.current.drawTitle());
    expect(drawCover).toHaveBeenCalledTimes(2);
    expect(hook.current.title).toBe("idle");
  });

  it("is drawn for new art after a failure on the old", async () => {
    drawCover.mockResolvedValueOnce({ status: "error" });
    const hook = show(untitled());
    await wait(0);
    readBook.mockResolvedValueOnce(answer(untitled({ art: fileAt("new-art") }))).mockResolvedValue(answer(shownBook()));
    await act(() => hook.current.refresh());
    expect(drawCover).toHaveBeenCalledTimes(2);
    expect(hook.current.title).toBe("idle");
  });

  it.each(["busy", "changed"])("reads the book again on %s, with no failure", async (status) => {
    drawCover.mockResolvedValue({ status });
    readBook.mockResolvedValue(answer(shownBook()));
    const hook = show(untitled());
    await wait(0);
    expect(readBook).toHaveBeenCalledTimes(1);
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(hook.current.title).toBe("idle");
  });

  it("is not asked for again while the book cannot be read", async () => {
    readBook.mockResolvedValueOnce(failed).mockResolvedValue(answer(shownBook()));
    const hook = show(untitled());
    await wait(0);
    expect(hook.current.title).toBe("drawing");
    await wait(2000);
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(hook.current.title).toBe("idle");
  });

  it("is drawn after the job that held the cover, where that kept the old art", async () => {
    const held = untitled();
    held.parts.cover = { ...held.parts.cover, open: "cover" };
    drawCover.mockResolvedValueOnce({ status: "busy" });
    readBook.mockResolvedValueOnce(answer(held)).mockResolvedValueOnce(answer(untitled()));
    const hook = show(untitled());
    await wait(0);
    expect(hook.current.title).toBe("idle");
    readBook.mockResolvedValue(answer(shownBook()));
    await wait(2000);
    expect(drawCover).toHaveBeenCalledTimes(2);
    expect(hook.current.title).toBe("idle");
  });

  it("gives up after three tries when nothing changes, and never loops", async () => {
    drawCover.mockResolvedValue({ status: "changed" });
    readBook.mockImplementation(async () => answer(untitled()));
    const hook = show(untitled());
    await wait(10 * MINUTE);
    expect(drawCover).toHaveBeenCalledTimes(3);
    expect(hook.current.title).toBe("failed");
  });

  it.each(["busy", "changed"])("waits two seconds after %s before it tries again", async (status) => {
    drawCover.mockResolvedValueOnce({ status });
    readBook.mockResolvedValue(answer(untitled()));
    const hook = show(untitled());
    await wait(1999);
    expect(readBook).toHaveBeenCalledTimes(1);
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(hook.current.title).toBe("drawing");
    readBook.mockResolvedValue(answer(shownBook()));
    await wait(1);
    expect(drawCover).toHaveBeenCalledTimes(2);
  });

  it("does not try again once the screen is left", async () => {
    drawCover.mockResolvedValue({ status: "busy" });
    readBook.mockResolvedValue(answer(untitled()));
    const { unmount } = renderHook(() => useBook(untitled()));
    await wait(1000);
    unmount();
    await wait(MINUTE);
    expect(drawCover).toHaveBeenCalledTimes(1);
  });

  it("counts the tries anew once no title was missing", async () => {
    drawCover.mockResolvedValue({ status: "error" });
    const hook = show(untitled());
    await wait(0);
    expect(hook.current.title).toBe("failed");
    readBook.mockResolvedValueOnce(answer(shownBook()));
    await act(() => hook.current.refresh());
    expect(hook.current.title).toBe("idle");

    // The same art, title, and place, whose picture is gone again.
    drawCover.mockResolvedValue({ status: "drawn" });
    readBook.mockResolvedValueOnce(answer(untitled())).mockResolvedValue(answer(shownBook()));
    await act(() => hook.current.refresh());
    expect(drawCover).toHaveBeenCalledTimes(2);
    expect(hook.current.title).toBe("idle");
  });
});
