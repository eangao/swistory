/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BOOK_ID } from "@/testing/shown";
import { later } from "@/testing/book-actions";
import { DownloadButton } from "./download-button";

const fetched = vi.fn();
const clicked: { href: string; download: string }[] = [];
const createObjectURL = vi.fn(() => "blob:one");
const revokeObjectURL = vi.fn();

const file = () =>
  new Response("bytes", {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=\"Noe.pdf\"; filename*=UTF-8''No%C3%A9.pdf",
    },
  });
const refusal = (status: number, body: string, type = "application/json") =>
  new Response(body, { status, headers: { "Content-Type": type } });
const redirected = () => Object.defineProperty(refusal(200, "<p>Sign in</p>", "text/html"), "redirected", { value: true });

beforeEach(() => {
  clicked.length = 0;
  fetched.mockReset().mockImplementation(async () => file());
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  vi.stubGlobal("fetch", fetched);
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download });
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const two = () =>
  render(
    <>
      <DownloadButton bookId={BOOK_ID} part={{ part: "book" }}>
        The book
      </DownloadButton>
      <DownloadButton bookId={BOOK_ID} part={{ part: "page", page: 2 }}>
        Page two
      </DownloadButton>
    </>,
  );
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));

describe("a download button", () => {
  it("says it is getting the file, keeps focus, and holds the other buttons until it is saved", async () => {
    const answer = later();
    fetched.mockReturnValue(answer.promise);
    two();
    const pressed = button("The book");

    await userEvent.click(pressed);

    expect(pressed).toHaveTextContent("Getting it ready...");
    expect(pressed).toHaveFocus();
    expect(pressed).toHaveAttribute("aria-disabled", "true");
    expect(button("Page two")).toBeDisabled();
    expect(screen.getAllByRole("status").map((each) => each.textContent)).toContain("Getting it ready...");
    await userEvent.click(pressed);
    expect(fetched).toHaveBeenCalledOnce();
    expect(fetched.mock.calls[0]![0]).toBe(`/books/${BOOK_ID}/download?part=book`);

    await act(async () => answer.give(file()));

    expect(clicked).toEqual([{ href: "blob:one", download: "Noé.pdf" }]);
    expect(pressed).toHaveTextContent("The book");
    expect(pressed).toHaveFocus();
    expect(button("Page two")).toBeEnabled();
  });

  it("releases the address only after the save has started", async () => {
    vi.useFakeTimers();
    two();

    await act(async () => void fireEvent.click(button("Page two")));
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(clicked).toHaveLength(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:one");
  });

  it.each([
    ["the server's message", () => refusal(403, '{"message":"This book is not approved"}'), "This book is not approved"],
    ["a sign in page it was sent to", redirected, "Please sign in again."],
    ["a page in place of a file", () => refusal(200, "<p></p>", "text/html; charset=utf-8"), "Please sign in again."],
    ["a failure with no message", () => refusal(504, "<p></p>", "text/html"), "The download could not be made. Try again."],
    ["no answer", () => Promise.reject(new TypeError("offline")), "The download could not be made. Try again."],
  ])("says what is wrong for %s, saves nothing, and can be pressed again", async (_, answer, words) => {
    fetched.mockImplementationOnce(async () => answer());
    two();

    await press("The book");

    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(button("Page two")).toBeEnabled();

    await press("The book");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(clicked).toHaveLength(1);
  });

  it("takes back what was wrong when another download starts", async () => {
    fetched.mockImplementationOnce(async () => refusal(504, "<p></p>", "text/html"));
    two();
    await press("The book");
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fetched.mockReturnValueOnce(later().promise);
    await press("Page two");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("saves nothing for an answer that comes after the button left the page, and holds no other", async () => {
    const answer = later();
    fetched.mockReturnValueOnce(answer.promise);
    const { unmount } = two();
    await press("The book");
    const { signal } = fetched.mock.calls[0]![1] as { signal: AbortSignal };

    unmount();
    await act(async () => answer.give(file()));

    expect(signal.aborted).toBe(true);
    expect(clicked).toEqual([]);
    two();
    expect(button("Page two")).toBeEnabled();
  });

  it("is off when the screen says so", () => {
    render(
      <DownloadButton bookId={BOOK_ID} part={{ part: "book" }} disabled>
        The book
      </DownloadButton>,
    );
    expect(button("The book")).toBeDisabled();
  });
});
