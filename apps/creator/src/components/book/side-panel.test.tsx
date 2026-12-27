/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import { approveAll, later, readBook, resetActions, serverHas } from "@/testing/book-actions";
import { BOOK_ID, fileAt, shownBook } from "@/testing/shown";
import { BookScreen } from "./book-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const ALL = "Approve all and open book";
const QUESTION = "Approve every page and the cover? Do this only if you have looked at each one.";
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const open = (shown: BookShown) => {
  serverHas(shown);
  render(<BookScreen initial={shown} check={false} />);
};

beforeEach(() => {
  resetActions();
  sessionStorage.clear();
});
afterEach(cleanup);

it("shows each character, and leads to changing them", () => {
  const characters = [
    { id: "c1", position: 1, name: "The shepherd", description: "A red robe", reference: fileAt("c1"), referenceState: "ready" },
    { id: "c2", position: 2, name: "The sheep", description: "White wool", reference: null, referenceState: "failed" },
  ] as unknown as BookShown["book"]["characters"];
  open(shownBook({ book: { characters } }));
  const panel = within(screen.getByRole("region", { name: "Characters" }));
  expect(panel.getByText("These stay the same on every page")).toBeInTheDocument();
  expect(panel.getAllByRole("listitem").map((each) => each.textContent)).toEqual([
    "The shepherdA red robe",
    "The sheepWhite wool",
  ]);
  expect(panel.getByRole("link", { name: "Edit characters" })).toHaveAttribute("href", `/books/${BOOK_ID}/characters`);
});

it("counts the cover as one", () => {
  open(shownBook({ page: { approved: true }, cover: { approved: true } }));
  expect(screen.getByText("2 of 3 approved")).toBeInTheDocument();
  const bar = screen.getByRole("progressbar", { name: "How much is approved" });
  expect(bar).toHaveAttribute("aria-valuenow", "2");
  expect(bar).toHaveAttribute("aria-valuemax", "3");
});

describe("Approve all", () => {
  it("asks first, and sends every part as it is shown", async () => {
    approveAll.mockReturnValue(new Promise(() => {}));
    const shown = shownBook();
    open(shown);
    await press(ALL);
    expect(screen.getByText(QUESTION)).toHaveFocus();
    expect(approveAll).not.toHaveBeenCalled();
    await press("Not yet");
    expect(button(ALL)).toHaveFocus();

    await press(ALL);
    await press("Approve all");
    expect(approveAll).toHaveBeenCalledExactlyOnceWith({
      bookId: BOOK_ID,
      seen: {
        title: "The Lost Sheep",
        cover: { titlePosition: "top", showReference: true, art: { key: "cover-art" }, titled: { key: "cover-titled" } },
        pages: shown.book.pages.map(({ text, tapTarget }, index) => ({
          text,
          tapTarget,
          picture: { key: `page-${index + 1}` },
        })),
      },
    });
  });

  it("on a book that changed says so, closes the question, and brings focus to the words", async () => {
    approveAll.mockResolvedValue({ status: "changed" });
    open(shownBook());
    await press(ALL);
    serverHas(shownBook({ page: { text: "Newer words" } }));
    await press("Approve all");
    expect(screen.getByRole("alert")).toHaveTextContent("This book changed. Please look again.");
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Newer words")).toBeInTheDocument();
    expect(document.activeElement).toContainElement(screen.getByRole("alert"));
    await press(ALL);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not take focus from elsewhere with a late answer", async () => {
    const slow = later();
    approveAll.mockReturnValue(slow.promise);
    open(shownBook());
    await press(ALL);
    await press("Approve all");
    const box = screen.getByRole("textbox", { name: "Words on page 1" });
    box.focus();
    await act(async () => slow.give({ status: "error" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(readBook).toHaveBeenCalled();
    expect(box).toHaveFocus();
  });

  it("closes the question when something is typed", async () => {
    open(shownBook());
    await press(ALL);
    await userEvent.type(screen.getByRole("textbox", { name: "Words on page 1" }), " More");
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument();
    expect(button(ALL)).toBeDisabled();
  });

  it.each<[string, Parameters<typeof shownBook>[0], string]>([
    ["a job", { part: { open: "narration" } }, "Something is still being made for this book."],
    [
      "a page with no picture",
      { page: { picture: null, pictureState: "failed" } },
      "Every page and the cover need a picture first.",
    ],
  ])("is off for %s, and says why", (_, given, hint) => {
    open(shownBook(given));
    expect(button(ALL)).toBeDisabled();
    expect(button(ALL)).toHaveAccessibleDescription(hint);
  });

  it("is off while the title is not on the cover, which can be tried again", async () => {
    open(shownBook({ cover: { titled: null } }));
    expect(await screen.findByText("The title could not be put on the cover.")).toBeInTheDocument();
    expect(button(ALL)).toBeDisabled();
    expect(button("Try again")).toBeEnabled();
  });

  it("gives way to the book once all is approved", () => {
    open(shownBook({ book: { state: "approved" } }));
    expect(screen.queryByRole("button", { name: ALL })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Read the book" })).toHaveAttribute("href", `/books/${BOOK_ID}/read`);
  });
});
