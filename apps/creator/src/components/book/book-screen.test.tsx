/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import { LEAVE_LINE } from "@/lib/making-words";
import { START_WORDS } from "@/lib/review-rules";
import { BOOK_ID, bookInMaking, fileAt, shownBook } from "@/testing/shown";
import { BookScreen } from "./book-screen";

const calls = vi.hoisted(() => ({ readBook: vi.fn(), continueBook: vi.fn(), stopMaking: vi.fn(), deleteStoryBook: vi.fn() }));
vi.mock("@/server/book-actions", () => calls);
vi.mock("@/server/book-edit-actions", () => ({ drawCover: vi.fn(async () => ({ status: "error" })) }));

const answer = (shown: BookShown) => ({ status: "shown", shown });
/** What the server has from now on. */
const serverHas = (shown: BookShown) => calls.readBook.mockImplementation(async () => answer(shown));
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const heading = () => screen.getByRole("heading", { level: 1 });
const open = (shown: BookShown, check = false) => {
  serverHas(shown);
  return render(<BookScreen initial={shown} check={check} />);
};

const stopped = (making = {}) =>
  shownBook({
    book: { state: "failed" },
    making: {
      status: "stopped",
      cancel: { allowed: false, creditsBack: false },
      next: { action: "carry_on", priceCode: null },
      ...making,
    },
  });
const retry = { action: "try_again", priceCode: "cost:book:6" } as const;

beforeEach(() => {
  Object.values(calls).forEach((call) => call.mockReset().mockResolvedValue({ status: "error" }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the making screen", () => {
  it("names the book, and says what is done", () => {
    open(bookInMaking());

    expect(heading()).toHaveTextContent("Making your story book");
    expect(screen.getByText("The Lost Sheep · Luke 15:3-7 · Soft watercolor")).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "What is done" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Story writtenDone",
      "Characters drawnDone",
      "Pictures1 of 3",
      "Read-aloud voiceWaiting",
    ]);
    // 1 of 1, 1 of 1, 1 of 3, 0 of 2.
    const bar = screen.getByRole("progressbar", { name: "How much is made" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "7");
    expect(screen.getByText(LEAVE_LINE)).toBeInTheDocument();
  });

  it("has a name for a book with no title yet, and the value of a character-building story", () => {
    open(bookInMaking({ book: { title: "", kind: "character", scriptureRef: null, value: "Kindness" } }));
    expect(screen.getByText("Your story book · Kindness · Soft watercolor")).toBeInTheDocument();
  });

  it("says what a characters job does", () => {
    open(shownBook({ making: { kind: "characters", steps: { story: null, characters: { state: "making", done: 0, of: 1 }, pictures: { state: "waiting", done: 0, of: 3 }, voice: null } } }));
    expect(heading()).toHaveTextContent("Drawing your pictures again");
    expect(within(screen.getByRole("list", { name: "What is done" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows the cover and each page with its state in words", () => {
    open(bookInMaking());
    const tiles = within(screen.getByRole("list", { name: "Pictures" })).getAllByRole("listitem");

    expect(tiles.map((tile) => tile.textContent)).toEqual(["CoverWaiting", "Page 1Ready", "Page 2Drawing now"]);
    expect(within(tiles[1]!).getByRole("img", { name: "Page 1" })).toHaveAttribute("src", fileAt("page-1").url);
    expect(within(tiles[2]!).queryByRole("img")).not.toBeInTheDocument();
  });

  it("asks for a new address when a picture does not load", async () => {
    open(bookInMaking());
    await act(async () => void fireEvent.error(screen.getByRole("img", { name: "Page 1" })));
    expect(calls.readBook).toHaveBeenCalledOnce();
  });

  it("lets the pages be checked only once the story is written", () => {
    open(bookInMaking());
    expect(screen.getByRole("link", { name: "Check the pages that are ready" })).toHaveAttribute(
      "href",
      `/books/${BOOK_ID}?check=1`,
    );
    cleanup();

    const steps = { story: { state: "making", done: 0, of: 1 }, characters: null, pictures: null, voice: null } as const;
    open(bookInMaking({ making: { steps } }));
    expect(screen.queryByRole("link", { name: "Check the pages that are ready" })).not.toBeInTheDocument();
  });

  it("turns to review by itself when the book is done", async () => {
    vi.useFakeTimers();
    open(bookInMaking());
    serverHas(shownBook());
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(heading()).not.toHaveTextContent("Making your story book");
    expect(screen.queryByText(LEAVE_LINE)).not.toBeInTheDocument();
  });

  it("shows review when asked to check early", () => {
    open(bookInMaking(), true);
    expect(heading()).not.toHaveTextContent("Making your story book");
  });

  it("says when the server cannot be reached", async () => {
    vi.useFakeTimers();
    open(bookInMaking());
    calls.readBook.mockResolvedValue({ status: "error" });
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(screen.getByText("We cannot reach swiStories right now. Trying again.")).toBeInTheDocument();
  });
});

describe("cancel", () => {
  it.each([
    [true, "Stop making this book? Your picture credits come back."],
    [
      false,
      "Stop making this book? The pictures have started, so the picture credits do not come back. What is made so far is kept.",
    ],
  ])("asks first, and says what happens to the credits (back: %s)", async (creditsBack, words) => {
    open(bookInMaking({ making: { cancel: { allowed: true, creditsBack } } }));
    await press("Cancel");
    expect(screen.getByText(words)).toHaveFocus();
    await press("Keep going");
    expect(screen.queryByText(words)).not.toBeInTheDocument();
    expect(button("Cancel")).toHaveFocus();
    expect(calls.stopMaking).not.toHaveBeenCalled();
  });

  it("is not there when it is not allowed", () => {
    open(bookInMaking({ making: { cancel: { allowed: false, creditsBack: false } } }));
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("stops the book, shows it as stopped, and leaves focus on the screen", async () => {
    calls.stopMaking.mockResolvedValue({ status: "stopped" });
    open(bookInMaking());
    await press("Cancel");
    serverHas(stopped());
    await press("Stop making it");

    expect(calls.stopMaking).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, creditsBack: true });
    expect(screen.getByText("You stopped this book. What was made is kept.")).toBeInTheDocument();
    expect(heading()).toHaveFocus();
  });

  it("asks again when the credits do not come back any more", async () => {
    calls.stopMaking.mockResolvedValue({ status: "look_again" });
    open(bookInMaking());
    await press("Cancel");
    serverHas(bookInMaking({ making: { cancel: { allowed: true, creditsBack: false } } }));
    await press("Stop making it");

    expect(screen.getByRole("alert")).toHaveTextContent("This book changed. Please look again.");
    expect(screen.getByText(/the picture credits do not come back/)).toBeInTheDocument();
    expect(button("Stop making it")).toHaveFocus();
    await press("Stop making it");
    expect(calls.stopMaking).toHaveBeenLastCalledWith({ bookId: BOOK_ID, creditsBack: false });
  });

  it("does not take focus from elsewhere when the late answer comes", async () => {
    let give!: (value: unknown) => void;
    calls.stopMaking.mockReturnValue(new Promise((resolve) => (give = resolve)));
    open(bookInMaking());
    await press("Cancel");
    await press("Stop making it");
    const link = screen.getByRole("link", { name: "Check the pages that are ready" });
    link.focus();
    serverHas(stopped());
    await act(async () => give({ status: "stopped" }));

    expect(screen.getByText("You stopped this book. What was made is kept.")).toBeInTheDocument();
    expect(heading()).not.toHaveFocus();
  });

  it.each([
    ["error", "Something went wrong. Try again."],
    ["look_again", "This book changed. Please look again."],
  ])("says %s when the book shows as before", async (status, words) => {
    calls.stopMaking.mockResolvedValue({ status });
    open(bookInMaking());
    await press("Cancel");
    await press("Stop making it");
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(calls.readBook).toHaveBeenCalled();

    await press("Keep going");
    await press("Cancel");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("a book that stopped or failed", () => {
  it.each([
    ["a stop", {}, "You stopped this book. What was made is kept.", "Carry on · free", null],
    [
      "a stop before the pictures",
      { next: retry },
      "You stopped this book before its pictures started. Your picture credits came back.",
      "Try again · 2 picture credits",
      { credits: 2, kind: "picture" },
    ],
    [
      "a failure",
      { status: "failed" as const, failureCode: "provider_refused" as const, next: retry },
      "We could not make this story as it is written. Your picture credits came back.",
      "Try again · 2 picture credits",
      { credits: 2, kind: "picture" },
    ],
  ])("after %s: its message, and a button that sends the cost it shows", async (_, making, message, label, shownCost) => {
    calls.continueBook.mockResolvedValue({ status: "started" });
    open(stopped(making));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "What is done" })).toBeInTheDocument();
    expect(screen.queryByText(LEAVE_LINE)).not.toBeInTheDocument();
    expect(button("Delete this book")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Make a new story" })).not.toBeInTheDocument();

    serverHas(bookInMaking());
    await press(label);
    expect(calls.continueBook).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID, shownCost });
    expect(screen.getByText(LEAVE_LINE)).toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(heading()).toHaveFocus();
  });

  it("is read again when it could not be deleted", async () => {
    calls.deleteStoryBook.mockResolvedValue({ status: "busy" });
    open(stopped());
    await press("Delete this book");
    serverHas(bookInMaking());
    await press("Delete");
    expect(calls.readBook).toHaveBeenCalledOnce();
    expect(screen.getByText(LEAVE_LINE)).toBeInTheDocument();
  });

  it("with nothing to try offers a new story and Delete", () => {
    open(stopped({ status: "failed", failureCode: "passage_missing", next: null }));
    expect(screen.getByText("We could not find this book's Bible passage.")).toBeInTheDocument();
    expect(screen.getByText("This book cannot be made from this plan.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Make a new story" })).toHaveAttribute("href", "/create");
    expect(button("Delete this book")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Try again|Carry on/ })).not.toBeInTheDocument();
  });

  it("shows one with no job at all", () => {
    open(shownBook({ book: { state: "failed" } }));
    expect(screen.getByText("This book cannot be made from this plan.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("holds the button when the price is missing", () => {
    const shown = stopped({ next: retry });
    open({ ...shown, costs: { ...shown.costs, "cost:book:6": null } });
    expect(button("Try again")).toBeDisabled();
    expect(screen.getByText("Prices are not set up yet")).toBeInTheDocument();
  });

  it.each([
    ["busy", START_WORDS.busy],
    ["not_switched_on", START_WORDS.not_switched_on],
    ["not_enough_credits", START_WORDS.not_enough_credits],
    ["no_price", START_WORDS.no_price],
    ["price_changed", START_WORDS.price_changed],
    ["error", START_WORDS.error],
    ["look_again", "This book changed. Please look again."],
  ])("says %s and reads the book again", async (status, words) => {
    calls.continueBook.mockResolvedValue({ status });
    open(stopped({ next: retry }));
    await press("Try again · 2 picture credits");
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(calls.readBook).toHaveBeenCalledOnce();
    expect(button("Try again · 2 picture credits")).toHaveFocus();
  });

  it("shows the new price after the price changed, and sends that one next", async () => {
    calls.continueBook.mockResolvedValue({ status: "price_changed" });
    const shown = stopped({ next: retry });
    open(shown);
    serverHas({ ...shown, costs: { ...shown.costs, "cost:book:6": { credits: 5, kind: "picture" } } });
    await press("Try again · 2 picture credits");

    expect(screen.getByRole("alert")).toHaveTextContent(START_WORDS.price_changed);
    await press("Try again · 5 picture credits");
    expect(calls.continueBook).toHaveBeenLastCalledWith({ bookId: BOOK_ID, shownCost: { credits: 5, kind: "picture" } });
  });

  it("says a missing price once, by the button", async () => {
    calls.continueBook.mockResolvedValue({ status: "no_price" });
    const shown = stopped({ next: retry });
    open(shown);
    serverHas({ ...shown, costs: { ...shown.costs, "cost:book:6": null } });
    await press("Try again · 2 picture credits");
    expect(screen.getAllByText(START_WORDS.no_price)).toHaveLength(1);
  });

  it("says nothing of a change it can show", async () => {
    calls.continueBook.mockResolvedValue({ status: "look_again" });
    open(stopped({ next: retry }));
    serverHas(stopped());
    await press("Try again · 2 picture credits");
    expect(button("Carry on · free")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
