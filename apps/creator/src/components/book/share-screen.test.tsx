/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import { deleteStoryBook, readBook, resetActions, serverHas } from "@/testing/book-actions";
import { BOOK_ID, fileAt, shownBook } from "@/testing/shown";
import { ShareScreen } from "./share-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const LOCKED = "You can download your book once every page and the cover are approved.";
const open = (shown: BookShown) => {
  serverHas(shown);
  return render(<ShareScreen initial={shown} />);
};
const approved = () => {
  const shown = shownBook({ book: { state: "approved" }, cover: { approved: true } });
  shown.book.pages.forEach((page) => (page.approved = true));
  return shown;
};
const buttons = () => screen.getAllByRole("button").map((each) => each.textContent);

beforeEach(resetActions);
afterEach(cleanup);

describe("the share screen of an approved book", () => {
  it("has the book's card with its cover, badges, and both ways on", () => {
    open(approved());

    expect(screen.getByRole("heading", { level: 1, name: "The Lost Sheep" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "The cover of The Lost Sheep" })).toHaveAttribute(
      "src",
      fileAt("cover-titled").url,
    );
    for (const badge of ["Luke 15:3-7", "Ages 3 to 5", "All pages approved"]) {
      expect(screen.getByText(badge)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Read the book" })).toHaveAttribute("href", `/books/${BOOK_ID}/read`);
    expect(screen.getByRole("link", { name: "Edit pages" })).toHaveAttribute("href", `/books/${BOOK_ID}`);
  });

  it("offers the whole book, both covers, and each page's picture", () => {
    open(approved());

    expect(screen.getByRole("heading", { level: 2, name: "Download" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download the whole book (PDF)" })).toBeEnabled();
    expect(screen.getByText("Cover, every page, and the end page.")).toBeInTheDocument();
    expect(buttons()).toEqual([
      "Download the whole book (PDF)",
      "Cover with title",
      "Cover without title",
      "Download page 1",
      "Download page 2",
      "Delete this book",
    ]);
    const tiles = within(screen.getByRole("list", { name: "Page pictures" })).getAllByRole("listitem");
    expect(tiles).toHaveLength(2);
    expect(within(tiles[0]!).getByRole("img", { name: "The picture on page 1" })).toBeInTheDocument();
    expect(screen.queryByText(LOCKED)).not.toBeInTheDocument();
  });
});

describe("the share screen of a book that is not approved", () => {
  it("counts what is approved, holds Read, and shows no download", () => {
    open(shownBook({ page: { approved: true } }));

    expect(screen.getByText("1 of 3 approved")).toBeInTheDocument();
    expect(screen.queryByText("All pages approved")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read the book" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Read the book" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit pages" })).toBeInTheDocument();
    expect(screen.getByText(LOCKED)).toBeInTheDocument();
    expect(buttons()).toEqual(["Read the book", "Delete this book"]);
  });

  it("shows a character-building story by its value, never a reference", () => {
    open(shownBook({ book: { kind: "character", scriptureRef: null, value: "Kindness" } }));

    expect(screen.getByText("Kindness")).toBeInTheDocument();
    expect(screen.queryByText(/Luke/)).not.toBeInTheDocument();
  });
});

describe("deleting from the share screen", () => {
  it("asks by name, and reads the book again when it is refused", async () => {
    deleteStoryBook.mockResolvedValue({ status: "busy" });
    open(approved());

    await userEvent.click(screen.getByRole("button", { name: "Delete this book" }));
    expect(screen.getByText("Delete The Lost Sheep? This cannot be undone.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleteStoryBook).toHaveBeenCalledWith({ bookId: BOOK_ID });
    expect(screen.getByRole("alert")).toHaveTextContent("Something is still being made for this book.");
    expect(readBook).toHaveBeenCalled();
  });
});
