/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import {
  approvePage,
  continueBook,
  drawMissingPictures,
  makeVoices,
  readBook,
  resetActions,
  savePageWords,
  serverHas,
} from "@/testing/book-actions";
import { picturesLoad } from "@/testing/pictures";
import { BOOK_ID, bookInMaking, shownBook } from "@/testing/shown";
import { BookScreen } from "./book-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const LOOK_ONLY = "You can look and approve now. Changes wait until the book is made.";
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const words = (page = 1) => screen.getByRole("textbox", { name: `Words on page ${page}` });
const list = () => screen.getByRole("navigation", { name: "Pages" });
const open = (shown: BookShown, check = false) => {
  serverHas(shown);
  return render(<BookScreen initial={shown} check={check} />);
};
const approved = { approved: true };
const secondOf = (shown: BookShown) => shown.book.pages[1]!;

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

describe("the top", () => {
  it("names the book, its kind and reference, and the age", () => {
    open(shownBook());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The Lost Sheep");
    expect(screen.getByText("Bible story · Luke 15:3-7")).toBeInTheDocument();
    expect(screen.getByText("Ages 3 to 5")).toBeInTheDocument();
    expect(
      screen.getByText("Check every page before a child reads it. You can change the words or ask for a new picture."),
    ).toBeInTheDocument();
  });

  it("shows the value of a character-building story, and never the word Bible", () => {
    const { container } = open(
      shownBook({ book: { kind: "character", scriptureRef: null, value: "Kindness", faithfulness: [] } }),
    );
    expect(screen.getByText("Character-building · Kindness")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Bible story|Bible passage|Read the passage/);
  });
});

describe("the list", () => {
  it("has the cover, every page, and the last one, by name and state", () => {
    const shown = shownBook({ page: approved, cover: { artState: "failed", art: null, titled: null } });
    open(shown);
    const items = within(list()).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(list()).getByRole("link", { name: "Cover, Could not be made" })).toHaveAttribute(
      "href",
      `/books/${BOOK_ID}/cover`,
    );
    expect(within(list()).getAllByRole("button").map((each) => each.querySelector(".sr-only")?.textContent)).toEqual([
      "Page 1, Approved",
      "Page 2, To check",
      "Last page",
    ]);
  });

  it("opens on the first page to check, else on page 1", () => {
    open(shownBook({ page: approved }));
    expect(button("Page 2, To check")).toHaveAttribute("aria-current", "page");
    expect(words(2)).toHaveValue("The words of page 2.");
    cleanup();

    const shown = shownBook({ page: approved });
    secondOf(shown).approved = true;
    open(shown);
    expect(button("Page 1, Approved")).toHaveAttribute("aria-current", "page");
  });

  it("opens what is picked, and leaves focus on the list", async () => {
    open(shownBook());
    await press("Page 2, To check");
    expect(words(2)).toBeInTheDocument();
    expect(button("Page 2, To check")).toHaveFocus();
    expect(button("Page 1, To check")).not.toHaveAttribute("aria-current");

    await press("Last page");
    expect(screen.getByRole("heading", { name: "Last page" })).toBeInTheDocument();
  });

  it("scrolls its own row, not the page, to the page that is open", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(500);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(44);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    open(shownBook());
    expect(within(list()).getByRole("list").scrollLeft).toBe(500 - (300 - 44) / 2);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe("words that are typed and not saved", () => {
  it("stay through a poll, another page, and a new mount", async () => {
    const poll = shownBook({ part: { open: null } });
    poll.parts.pages[1]!.open = "page_picture";
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { unmount } = open(poll);
    await userEvent.clear(words());
    await userEvent.type(words(), "Mine");

    const newer = shownBook({ page: { text: "From another tab" }, book: { title: "Newer" } });
    serverHas(newer);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Newer");
    expect(words()).toHaveValue("Mine");

    await press("Page 2, To check");
    await press("Page 1, To check");
    expect(words()).toHaveValue("Mine");

    unmount();
    open(newer);
    expect(words()).toHaveValue("Mine");
  });

  it("do not keep another tab's change from a page where nothing is typed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = shownBook();
    first.parts.pages[1]!.open = "narration";
    open(first);
    serverHas(shownBook({ page: { text: "From another tab" } }));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(words()).toHaveValue("From another tab");
  });

  it("hold the approval of all, but not of another page", async () => {
    open(shownBook());
    await userEvent.type(words(), " More");
    await press("Page 2, To check");
    expect(button("Approve this page")).toBeEnabled();
    expect(button("Approve all and open book")).toBeDisabled();
  });
});

describe("the messages", () => {
  const ended = (making = {}) =>
    shownBook({
      making: {
        kind: "characters",
        status: "stopped",
        cancel: { allowed: false, creditsBack: false },
        next: { action: "carry_on", priceCode: null },
        ...making,
      },
    });

  it("says that not every picture was drawn again, and carries on", async () => {
    continueBook.mockResolvedValue({ status: "started" });
    open(ended());
    expect(
      screen.getByText("Not every picture was drawn again. Some pages still show the old look."),
    ).toBeInTheDocument();
    const going = ended({ status: "making", next: null });
    serverHas(going);
    await press("Carry on · free");
    expect(continueBook).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, shownCost: null });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Drawing your pictures again");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("after a failure gives the reason, and the price of another try", async () => {
    open(ended({ status: "failed", failureCode: "provider_down", next: { action: "try_again", priceCode: "cost:characters" } }));
    expect(
      screen.getByText("Something went wrong while making your book. Your picture credits came back."),
    ).toBeInTheDocument();
    await press("Try again · 3 picture credits");
    expect(continueBook).toHaveBeenCalledWith({ bookId: BOOK_ID, shownCost: { credits: 3, kind: "picture" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  });

  it("warns before an approved book is changed", () => {
    open(shownBook({ book: { state: "approved" } }));
    expect(screen.getByText("This book is approved. Changing it means checking it again.")).toBeInTheDocument();
    cleanup();
    open(shownBook());
    expect(screen.queryByText(/This book is approved/)).not.toBeInTheDocument();
  });

  it("draws the missing pictures, free", async () => {
    drawMissingPictures.mockResolvedValue({ status: "busy" });
    open(shownBook({ making: { status: "done", next: { action: "missing_pictures", priceCode: null } } }));
    await press("Draw the missing pictures · free");
    expect(drawMissingPictures).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Something is still being made for this page. Try again in a moment.",
    );
  });

  it("makes the voices, free, and leaves focus on the screen when the line goes", async () => {
    makeVoices.mockResolvedValue({ status: "started" });
    open(shownBook({ page: { narrations: [] } }));
    expect(screen.getByText("Some pages have no read-aloud voice yet.")).toBeInTheDocument();
    serverHas(shownBook());
    await press("Make the voices · free");
    expect(makeVoices).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });
    expect(screen.queryByText("Some pages have no read-aloud voice yet.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("come in order", () => {
    const shown = ended({ next: { action: "missing_pictures", priceCode: null } });
    shown.book.state = "approved";
    shown.book.pages[0]!.narrations = [];
    open(shown);
    const lines = screen.getAllByRole("status").map((each) => each.textContent).filter(Boolean);
    expect(lines.slice(0, 4)).toEqual([
      "Not every picture was drawn again. Some pages still show the old look.",
      "This book is approved. Changing it means checking it again.",
      "Some pictures could not be made.",
      "Some pages have no read-aloud voice yet.",
    ]);
  });
});

describe("while the book is still being made", () => {
  it("lets a ready page be looked at and approved, and nothing else", async () => {
    approvePage.mockResolvedValue({ status: "approved" });
    open(bookInMaking({ book: { characters: [] } }), true);
    expect(screen.getByText(LOOK_ONLY)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See how it is coming along" })).toHaveAttribute("href", `/books/${BOOK_ID}`);

    expect(words()).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: /What the child taps/ })).toHaveAttribute("readonly");
    for (const name of [/^New picture/, /^Rewrite words/, "Edit characters", "Approve all and open book"]) {
      expect(button(name)).toBeDisabled();
    }
    // The cover's screen opens only for a book that is made.
    expect(within(list()).queryByRole("link")).not.toBeInTheDocument();
    expect(within(list()).getByText("Cover, Being made")).toBeInTheDocument();

    await press("Approve this page");
    expect(approvePage).toHaveBeenCalledOnce();

    await press("Page 2, Being made");
    expect(button("Approve this page")).toBeDisabled();
    await press("Last page");
    expect(screen.getByRole("textbox", { name: "Question 1" })).toHaveAttribute("readonly");
    expect(button("Add a question")).toBeDisabled();
    expect(readBook).toHaveBeenCalled();
  });

  it("holds what was typed before, which can be put back", async () => {
    const first = open(shownBook());
    await userEvent.type(words(), " More");
    first.unmount();
    open(shownBook({ making: { kind: "characters", pages: [] } }), true);
    expect(button("Save words")).toBeDisabled();
    await press("Put back the words");
    expect(words()).toHaveValue("The words of page 1.");
    expect(savePageWords).not.toHaveBeenCalled();
  });
});

describe("turning from one screen to the other", () => {
  const said = (text: string) => screen.queryByText(text);
  const READY = "Your story book is ready to check.";

  it("is said in a region that was there before, and takes focus along", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open(bookInMaking());
    const regions = screen.getAllByRole("status");
    expect(said(READY)).not.toBeInTheDocument();
    button("Cancel").focus();
    serverHas(shownBook());
    await act(() => vi.advanceTimersByTimeAsync(2000));

    expect(regions).toContain(said(READY));
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("leaves focus that was elsewhere", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    open(bookInMaking());
    elsewhere.focus();
    serverHas(shownBook());
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(said(READY)).toBeInTheDocument();
    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it("is said on the way back too", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = shownBook();
    first.parts.pages[1]!.open = "narration";
    open(first);
    serverHas(shownBook({ making: { kind: "characters" } }));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(said("Your story book is being made.")).toBeInTheDocument();
  });

  it("is not said when a link was followed to the pages", () => {
    const shown = bookInMaking();
    const { rerender } = open(shown);
    rerender(<BookScreen initial={shown} check />);
    expect(screen.getByText(LOOK_ONLY)).toBeInTheDocument();
    expect(said(READY)).not.toBeInTheDocument();
  });
});
