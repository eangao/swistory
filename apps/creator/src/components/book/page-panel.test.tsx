/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import {
  approvePage,
  later,
  makeNewPicture,
  readBook,
  resetActions,
  rewriteWords,
  savePageTapLabel,
  savePageWords,
  serverHas,
} from "@/testing/book-actions";
import { pictureFails, pictureLoads, picturesLoad } from "@/testing/pictures";
import { BOOK_ID, fileAt, shownBook } from "@/testing/shown";
import { BookScreen } from "./book-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const noButton = (name: string | RegExp) => expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
const press = (name: string | RegExp) => userEvent.click(button(name));
const words = () => screen.getByRole("textbox", { name: /^Words on page/ });
const label = () => screen.getByRole("textbox", { name: /^What the child taps/ });
const write = async (box: HTMLElement, text: string) => {
  await userEvent.clear(box);
  if (text) await userEvent.type(box, text);
};
const open = (shown: BookShown) => {
  serverHas(shown);
  return render(<BookScreen initial={shown} check={false} />);
};
const PAGE = shownBook().book.pages[0]!;
const ONE = { credits: 1, kind: "picture" };
const LOOK_AGAIN = "This page changed. Please look again.";
const VERSION = "Please use your own words here. Most Bible versions need their publisher's permission.";

beforeEach(() => {
  picturesLoad();
  resetActions();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the picture", () => {
  it("shows with its state, and asks for a new address when it does not load", async () => {
    open(shownBook());
    const picture = screen.getByRole("img", { name: "The picture on page 1" });
    expect(picture).toHaveAttribute("src", fileAt("page-1").url);
    await act(async () => void fireEvent.error(picture));
    expect(readBook).toHaveBeenCalledOnce();
  });

  it("stays under a soft cover while a new one is drawn, and not while words are written", async () => {
    open(shownBook({ part: { open: "page_picture" } }));
    await press("Page 1, Being made");
    expect(screen.getByRole("img", { name: "The picture on page 1" })).toBeInTheDocument();
    expect(screen.getByText("Drawing a new picture...")).toBeInTheDocument();
    expect(button("Approve this page")).toBeDisabled();
    cleanup();

    open(shownBook({ part: { open: "page_words" } }));
    await press("Page 1, Being made");
    expect(screen.queryByText("Drawing a new picture...")).not.toBeInTheDocument();
    expect(screen.getByText("Writing new words...")).toBeInTheDocument();
    expect(words()).toHaveAttribute("readonly");
  });

  it("that could not be drawn says so, and a new one is free", async () => {
    makeNewPicture.mockResolvedValue({ status: "started" });
    open(shownBook({ page: { picture: null, pictureState: "failed" }, part: { newPictureFree: true } }));
    await press("Page 1, Could not be made");
    expect(screen.getByText("This picture could not be made.")).toBeInTheDocument();
    expect(button("Approve this page")).toBeDisabled();
    await press("New picture · free");
    expect(makeNewPicture).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageNumber: 1, shownCost: null });
  });

  it("names the price of a new one, and says when the last try failed", async () => {
    makeNewPicture.mockResolvedValue({ status: "not_enough_credits" });
    open(shownBook({ part: { lastTryFailed: "provider_down" } }));
    expect(screen.getByText("The new picture could not be made. Your picture credit came back.")).toBeInTheDocument();
    await press("New picture · 1 picture credit");
    expect(makeNewPicture).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageNumber: 1, shownCost: ONE });
    expect(screen.getByRole("alert")).toHaveTextContent("You do not have enough picture credits.");
  });
});

describe("the words", () => {
  it("have no line about Bible versions on a character-building story", async () => {
    open(shownBook({ book: { kind: "character", value: "honesty", scriptureRef: null } }));
    await userEvent.type(words(), " More");
    expect(button("Save words")).toBeEnabled();
    expect(screen.queryByText(VERSION)).not.toBeInTheDocument();
  });

  it("offer to be saved only once they differ, with a count and the line about versions", async () => {
    open(shownBook());
    expect(screen.getByText("5 of 25 words")).toBeInTheDocument();
    noButton("Save words");
    expect(screen.queryByText(VERSION)).not.toBeInTheDocument();

    await userEvent.type(words(), " ");
    noButton("Save words");
    expect(words()).toHaveValue("The words of page 1. ");

    await userEvent.type(words(), "More");
    expect(screen.getByText("6 of 25 words")).toBeInTheDocument();
    expect(screen.getByText(VERSION)).toBeInTheDocument();
    expect(button("Rewrite words · 1 picture credit")).toBeDisabled();
    expect(button("Approve this page")).toBeDisabled();

    await press("Put back the words");
    expect(words()).toHaveValue("The words of page 1.");
    noButton("Save words");
    expect(button("Approve this page")).toBeEnabled();
    expect(screen.getByText("Put back")).toHaveFocus();
  });

  it("over the limit, or none at all, cannot be saved", async () => {
    open(shownBook());
    await write(words(), Array(26).fill("a").join(" "));
    expect(button("Save words")).toBeDisabled();
    expect(screen.getByText("At most 25 words for ages 3 to 5")).toBeInTheDocument();
    expect(words()).toBeInvalid();
    await write(words(), "");
    expect(button("Save words")).toBeDisabled();
    expect(screen.getByText("Write the words of this page")).toBeInTheDocument();
  });

  it("are saved, and the old ones are never seen in between", async () => {
    const [saving, reading] = [later(), later()];
    savePageWords.mockReturnValue(saving.promise);
    open(shownBook());
    await write(words(), "New words ");
    readBook.mockReturnValue(reading.promise);
    await press("Save words");
    expect(savePageWords).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageId: PAGE.id, text: "New words" });
    expect(button("Save words")).toHaveAttribute("aria-disabled", "true");

    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push((words() as HTMLTextAreaElement).value));
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    await act(async () => saving.give({ status: "saved" }));
    expect(words()).toHaveValue("New words ");
    await act(async () => reading.give({ status: "shown", shown: shownBook({ page: { text: "New words" } }) }));
    watch.disconnect();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain("The words of page 1.");

    expect(words()).toHaveValue("New words");
    noButton("Save words");
    expect(screen.getByText("Saved")).toHaveFocus();
  });

  it("keep what is typed during the save", async () => {
    const saving = later();
    savePageWords.mockReturnValue(saving.promise);
    open(shownBook());
    await write(words(), "New");
    await press("Save words");
    await userEvent.type(words(), " words");
    serverHas(shownBook({ page: { text: "New" } }));
    await act(async () => saving.give({ status: "saved" }));
    expect(words()).toHaveValue("New words");
    expect(words()).toHaveFocus();
    expect(button("Save words")).toBeEnabled();
  });

  it.each([
    [{ status: "refused", reason: "That is not for children." }, "That is not for children."],
    [{ status: "busy" }, "Something is still being made for this page. Try again in a moment."],
    [{ status: "look_again" }, LOOK_AGAIN],
    [{ status: "error" }, "Something went wrong. Try again."],
  ])("stay in the box when they are not saved: %o", async (answer, says) => {
    savePageWords.mockResolvedValue(answer);
    open(shownBook());
    await write(words(), "New words");
    await press("Save words");
    expect(screen.getByRole("alert")).toHaveTextContent(says);
    expect(words()).toHaveValue("New words");
    expect(readBook).toHaveBeenCalledOnce();
    await press("Put back the words");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("wait while something is made for the page", async () => {
    open(shownBook({ part: { open: "narration" } }));
    await press(/^Page 1,/);
    await write(words(), "New words");
    expect(button("Save words")).toBeDisabled();
    expect(
      screen.getByText("Something is still being made for this page. Try again in a moment."),
    ).toBeInTheDocument();
  });

  it("are rewritten at the price that is shown", async () => {
    rewriteWords.mockResolvedValue({ status: "price_changed" });
    open(shownBook({ part: { wordsFailure: "provider_down" } }));
    expect(screen.getByText("The words could not be rewritten. Your picture credit came back.")).toBeInTheDocument();
    await press("Rewrite words · 1 picture credit");
    expect(rewriteWords).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageNumber: 1, shownCost: ONE });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The price of this has changed. Please look at the button again.",
    );
  });
});

describe("the line about a rewrite that failed", () => {
  const FAILED = "The words could not be rewritten. Your picture credit came back.";
  const failed = { wordsFailure: "provider_down" } as const;
  const line = () => screen.queryByText(FAILED);

  it("goes once the page is approved", async () => {
    open(shownBook({ page: { approved: true }, part: failed }));
    await press("Page 1, Approved");
    expect(line()).not.toBeInTheDocument();
  });

  it("goes once words were saved by hand, and comes back with a newer failure", async () => {
    open(shownBook({ part: failed }));
    savePageWords.mockResolvedValueOnce({ status: "error" });
    await write(words(), "New words");
    await press("Save words");
    expect(line()).toBeInTheDocument();

    savePageWords.mockResolvedValue({ status: "saved" });
    serverHas(shownBook({ page: { text: "New words" }, part: failed }));
    await press("Save words");
    expect(line()).not.toBeInTheDocument();

    // Refused: nothing was charged, so no credit came back.
    rewriteWords.mockResolvedValue({ status: "price_changed" });
    await press("Rewrite words · 1 picture credit");
    expect(line()).not.toBeInTheDocument();

    rewriteWords.mockResolvedValue({ status: "started" });
    await press("Rewrite words · 1 picture credit");
    expect(line()).toBeInTheDocument();
  });
});

describe("the way to the notes", () => {
  const LINE = "See what was added to the Bible passage, below.";
  const faithfulness = [{ pageNumber: 1, note: "The shepherd sings." }];
  const link = () => screen.queryByRole("link", { name: LINE });

  it("stands just above the approval, on a narrow screen only, and leads to a part that takes focus", () => {
    open(shownBook({ book: { faithfulness } }));
    expect(link()).toHaveClass("lg:hidden");
    const notes = document.querySelector(link()!.getAttribute("href")!);
    expect(notes).toBe(screen.getByRole("region", { name: "The Bible passage" }));
    expect(notes).toHaveAttribute("tabindex", "-1");
    const order = link()!.compareDocumentPosition(button("Approve this page"));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ["a page with none", { faithfulness: [{ pageNumber: 2, note: "It rains." }] }],
    ["a story not checked yet", { faithfulness: null }],
    ["a character-building story", { kind: "character", faithfulness }],
  ] as const)("is not there for %s", (_, book) => {
    open(shownBook({ book: book as never }));
    expect(link()).not.toBeInTheDocument();
  });
});

describe("the tap label", () => {
  it("shows what the child reads, takes at most four words, and is saved", async () => {
    savePageTapLabel.mockResolvedValue({ status: "saved" });
    open(shownBook());
    expect(screen.getByText("What the child taps: Tap the sheep!")).toBeInTheDocument();
    noButton("Save label");

    await write(label(), "the one small lost sheep");
    expect(screen.getByText("At most four words")).toBeInTheDocument();
    expect(button("Save label")).toBeDisabled();
    await write(label(), "");
    expect(screen.getByText("Write what the child taps")).toBeInTheDocument();

    await write(label(), "the lamb");
    expect(screen.getByText("What the child taps: Tap the lamb!")).toBeInTheDocument();
    expect(button("Approve this page")).toBeDisabled();
    serverHas(shownBook({ page: { tapTarget: { ...PAGE.tapTarget, label: "the lamb" } } }));
    await press("Save label");
    expect(savePageTapLabel).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageId: PAGE.id, label: "the lamb" });
    expect(label()).toHaveValue("the lamb");
    expect(button("Approve this page")).toBeEnabled();
  });
});

describe("the approval", () => {
  const seen = { text: PAGE.text, tapTarget: PAGE.tapTarget, picture: { key: "page-1" } };

  it("sends what is on the screen though a newer book is on its way", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const slow = later();
    const shown = shownBook();
    shown.parts.pages[1]!.open = "narration";
    open(shown);
    readBook.mockReturnValue(slow.promise);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(readBook).toHaveBeenCalledOnce();

    approvePage.mockResolvedValue({ status: "changed" });
    const newer = shownBook({ page: { text: "Newer words" } });
    serverHas(newer);
    await press("Approve this page");
    expect(approvePage).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, pageId: PAGE.id, seen });
    expect(words()).toHaveValue("Newer words");
    expect(screen.getByRole("alert")).toHaveTextContent(LOOK_AGAIN);
    expect(button("Approve this page")).toBeEnabled();
  });

  describe("waits for the picture", () => {
    const HINT = "You can approve this page once its picture shows.";
    const LOST = "This picture could not be loaded. Check your connection and load the page again.";
    const approve = () => button("Approve this page");
    const picture = () => screen.getByRole("img", { name: "The picture on page 1" });
    beforeEach(() => void vi.restoreAllMocks());

    it("to load, and says so", async () => {
      open(shownBook());
      expect(approve()).toBeDisabled();
      expect(approve()).toHaveAccessibleDescription(HINT);
      await pictureLoads(picture());
      expect(approve()).toBeEnabled();
      expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    it("on each page anew", async () => {
      open(shownBook());
      await pictureLoads(picture());
      await press("Page 2, To check");
      expect(approve()).toBeDisabled();
      await press("Page 1, To check");
      expect(approve()).toBeDisabled();
    });

    it("when it changes under the button, which keeps focus", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const shown = shownBook();
      shown.parts.pages[1]!.open = "narration";
      open(shown);
      await pictureLoads(picture());
      act(() => approve().focus());
      serverHas(shownBook({ page: { picture: fileAt("page-1-new") } }));
      await act(() => vi.advanceTimersByTimeAsync(2000));

      expect(picture()).toHaveAttribute("src", fileAt("page-1-new").url);
      expect(approve()).toHaveFocus();
      expect(approve()).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(approve());
      expect(approvePage).not.toHaveBeenCalled();
      await pictureLoads(picture());
      expect(approve()).not.toHaveAttribute("aria-disabled", "true");
    });

    it("not again for a new address of the same one", async () => {
      open(shownBook());
      await pictureLoads(picture());
      serverHas(shownBook({ time: 2 }));
      await pictureFails(picture());
      expect(picture()).toHaveAttribute("src", fileAt("page-1", 2).url);
      expect(approve()).toBeEnabled();
    });

    it("that never comes, with a line in its place", async () => {
      open(shownBook());
      serverHas(shownBook({ time: 2 }));
      await pictureFails(picture());
      expect(screen.queryByText(LOST)).not.toBeInTheDocument();
      expect(approve()).toBeDisabled();
      await pictureFails(picture());
      expect(screen.getByText(LOST)).toBeInTheDocument();
      expect(approve()).toBeDisabled();
      expect(screen.getByText(HINT)).toBeInTheDocument();
      expect(readBook).toHaveBeenCalledOnce();
    });
  });

  it("says Approved, and leads to the next page to check only when asked", async () => {
    approvePage.mockResolvedValue({ status: "approved" });
    open(shownBook());
    serverHas(shownBook({ page: { approved: true } }));
    await press("Approve this page");
    noButton("Approve this page");
    expect(words()).toHaveAccessibleName("Words on page 1");
    expect(screen.getByText("Approved", { selector: "[role=status]" })).toHaveFocus();

    await press("Next page to check");
    expect(screen.getByRole("heading", { name: "Page 2" })).toHaveFocus();
    expect(button("Approve this page")).toBeEnabled();
  });

  it("offers no next page when none is left", () => {
    const shown = shownBook({ page: { approved: true } });
    shown.book.pages[1]!.approved = true;
    open(shown);
    noButton("Next page to check");
  });

  it.each([
    ["not_ready", LOOK_AGAIN],
    ["error", "Something went wrong. Try again."],
  ])("says %s", async (status, says) => {
    approvePage.mockResolvedValue({ status });
    open(shownBook());
    await press("Approve this page");
    expect(screen.getByRole("alert")).toHaveTextContent(says);
    expect(readBook).toHaveBeenCalledOnce();
  });

  it("does not take focus from where the grown-up now works", async () => {
    const slow = later();
    approvePage.mockReturnValue(slow.promise);
    open(shownBook());
    await press("Approve this page");
    words().focus();
    serverHas(shownBook({ page: { approved: true } }));
    await act(async () => slow.give({ status: "approved" }));
    expect(words()).toHaveFocus();
  });
});
