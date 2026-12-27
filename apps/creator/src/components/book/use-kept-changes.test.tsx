/** @vitest-environment jsdom */
import { act, cleanup, configure, render, renderHook, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { BookShown } from "@/lib/book-shown";
import { BOOK_ID, shownBook } from "@/testing/shown";
import { useKeptChanges } from "./use-kept-changes";

const KEY = `swistory:review:${BOOK_ID}`;
type Page = Partial<BookShown["book"]["pages"][number]>;
const bookWith = (page: Page = {}, book = {}) => shownBook({ page, book }).book;
const PAGE = bookWith().pages[0]!.id;
const saved = bookWith().pages[0]!.text;

const show = (book = bookWith()) =>
  renderHook(({ book }) => useKeptChanges(book), { initialProps: { book } });
const closingWarns = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  configure({ reactStrictMode: false });
  vi.restoreAllMocks();
});

it("starts with nothing typed", () => {
  const { result } = show();
  expect(result.current.changes).toEqual({ words: {}, labels: {}, questions: null });
  expect(result.current.isUnsaved).toBe(false);
  expect(closingWarns()).toBe(false);
});

it("keeps what is typed until it is what is saved, and warns before the tab closes", () => {
  const { result } = show();
  act(() => result.current.setWords(PAGE, "New words"));
  act(() => result.current.setLabel(PAGE, "the lamb"));
  act(() => result.current.setQuestions(["Why?"]));
  expect(result.current.changes).toEqual({ words: { [PAGE]: "New words" }, labels: { [PAGE]: "the lamb" }, questions: ["Why?"] });
  expect(result.current.isUnsaved).toBe(true);
  expect(result.current.isPageUnsaved(PAGE)).toBe(true);
  expect(closingWarns()).toBe(true);

  act(() => result.current.setWords(PAGE, saved));
  act(() => result.current.setLabel(PAGE, "the sheep"));
  expect(result.current.isPageUnsaved(PAGE)).toBe(false);
  expect(result.current.isUnsaved).toBe(true);
  act(() => result.current.setQuestions(null));
  expect(result.current.isUnsaved).toBe(false);
  expect(closingWarns()).toBe(false);
  expect(sessionStorage.getItem(KEY)).toBeNull();
});

it("leaves a space at the end in the box, and does not call it a change", () => {
  const { result, rerender } = show();
  act(() => result.current.setWords(PAGE, `${saved} `));
  expect(result.current.isUnsaved).toBe(false);
  rerender({ book: bookWith() });
  expect(result.current.changes.words[PAGE]).toBe(`${saved} `);

  // The words are changed elsewhere: a space is nothing to hide them for.
  rerender({ book: bookWith({ text: "From elsewhere" }) });
  expect(result.current.changes.words).toEqual({});
});

it.each([false, true])("outlives a poll and a new mount (strict mode: %s)", (reactStrictMode) => {
  configure({ reactStrictMode });
  const first = show();
  act(() => first.result.current.setWords(PAGE, "New words"));
  first.rerender({ book: bookWith({ text: "From elsewhere" }) });
  expect(first.result.current.changes.words[PAGE]).toBe("New words");
  first.unmount();

  const second = show(bookWith({ text: "From elsewhere" }));
  expect(second.result.current.changes.words[PAGE]).toBe("New words");
  expect(second.result.current.isUnsaved).toBe(true);
});

it("lets go of words once they are saved, so that later ones show", () => {
  const { result, rerender } = show();
  act(() => result.current.setWords(PAGE, "New words "));
  rerender({ book: bookWith({ text: "New words" }) });
  expect(result.current.changes.words).toEqual({});
  rerender({ book: bookWith({ text: "Rewritten words" }) });
  expect(result.current.changes.words).toEqual({});
  expect(sessionStorage.getItem(KEY)).toBeNull();
});

it("lets go of the questions once they are saved", () => {
  const { result, rerender } = show();
  act(() => result.current.setQuestions(["Why? ", "Who?"]));
  rerender({ book: bookWith({}, { questions: ["Why?", "Who?"] }) });
  expect(result.current.changes.questions).toBeNull();
});

it("drops what was typed for a page that is not in the book", () => {
  sessionStorage.setItem(KEY, JSON.stringify({ words: { gone: "Old" }, labels: { gone: "x" }, questions: null }));
  const { result } = show();
  expect(result.current.changes).toEqual({ words: {}, labels: {}, questions: null });
  expect(result.current.isUnsaved).toBe(false);
});

it.each(["{", "null", "7", '{"words":[1]}', '{"words":{},"labels":{},"questions":[1]}'])(
  "takes junk in the store as nothing: %s",
  (junk) => {
    sessionStorage.setItem(KEY, junk);
    expect(show().result.current.isUnsaved).toBe(false);
  },
);

it("works when the browser has no room, or no store at all", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  const { result } = show();
  act(() => result.current.setWords(PAGE, "New words"));
  expect(result.current.changes.words[PAGE]).toBe("New words");
  cleanup();

  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
  const other = show();
  act(() => other.result.current.setLabel(PAGE, "the lamb"));
  expect(other.result.current.changes.labels[PAGE]).toBe("the lamb");
});

it("gives back what is kept only after the page is one with what the server drew", () => {
  sessionStorage.setItem(KEY, JSON.stringify({ words: { [PAGE]: "Kept words" }, labels: {}, questions: null }));
  const book = bookWith();
  function Words() {
    const { changes } = useKeptChanges(book);
    return <p>{changes.words[PAGE] ?? saved}</p>;
  }
  const box = document.createElement("div");
  document.body.append(box);
  box.innerHTML = renderToString(<Words />);
  expect(box).toHaveTextContent(saved);

  const complain = vi.spyOn(console, "error");
  render(<Words />, { container: box, hydrate: true });
  expect(screen.getByText("Kept words")).toBeInTheDocument();
  expect(complain).not.toHaveBeenCalled();
  box.remove();
});
