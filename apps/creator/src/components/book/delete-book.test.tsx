/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BOOK_ID } from "@/testing/shown";
import { DeleteBook } from "./delete-book";

const deleteStoryBook = vi.fn();
vi.mock("@/server/book-actions", () => ({ deleteStoryBook: (input: unknown) => deleteStoryBook(input) }));

const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => void deleteStoryBook.mockReset());
afterEach(cleanup);

describe("DeleteBook", () => {
  const ask = async (title = "The Lost Sheep") => {
    render(<DeleteBook bookId={BOOK_ID} title={title} />);
    await userEvent.click(button("Delete this book"));
  };

  it.each([
    ["The Lost Sheep", "Delete The Lost Sheep? This cannot be undone."],
    ["", "Delete this book? This cannot be undone."],
  ])("asks first and names the book %s", async (title, words) => {
    await ask(title);
    expect(screen.getByText(words)).toHaveFocus();
    expect(deleteStoryBook).not.toHaveBeenCalled();
    await userEvent.click(button("Keep it"));
    expect(button("Delete this book")).toHaveFocus();
  });

  it("sends the book, once", async () => {
    let answer!: (value: unknown) => void;
    deleteStoryBook.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await ask();
    await userEvent.click(button("Delete"));
    await userEvent.click(button("Delete"));
    expect(deleteStoryBook).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });

    await act(async () => answer({ status: "error" }));
    expect(button("Delete")).not.toHaveAttribute("aria-disabled", "true");
  });

  it.each([
    ["busy", "Something is still being made for this book. Try again in a moment."],
    ["gone", "This book is already gone."],
    ["error", "We could not delete that. Try again."],
  ])("says %s, and has the book read again", async (status, words) => {
    deleteStoryBook.mockResolvedValue({ status });
    const onRefused = vi.fn();
    render(<DeleteBook bookId={BOOK_ID} title="The Lost Sheep" onRefused={onRefused} />);
    await userEvent.click(button("Delete this book"));
    expect(onRefused).not.toHaveBeenCalled();
    await userEvent.click(button("Delete"));
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(onRefused).toHaveBeenCalledOnce();
  });
});
