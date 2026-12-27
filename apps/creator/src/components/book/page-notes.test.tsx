/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readPassage, resetActions } from "@/testing/book-actions";
import { BOOK_ID, shownBook } from "@/testing/shown";
import { PageNotes } from "./page-notes";

vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const button = (name: string) => screen.getByRole("button", { name });
const show = (book = {}, pageNumber: number | null = 1) =>
  render(<PageNotes book={shownBook({ book }).book} pageNumber={pageNumber} />);
const LINE = "These notes are from the last check of this page. Words you change by hand are not checked again.";

beforeEach(resetActions);
afterEach(cleanup);

describe("the notes", () => {
  const faithfulness = [
    { pageNumber: 1, note: "The shepherd sings." },
    { pageNumber: 2, note: "It rains." },
  ];

  it("are those of the page", () => {
    show({ faithfulness });
    expect(screen.getByRole("heading", { name: "Added to the Bible passage" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((note) => note.textContent)).toEqual(["The shepherd sings."]);
    expect(screen.getByText(LINE)).toBeInTheDocument();
  });

  it("say when there are none", () => {
    show({ faithfulness: [faithfulness[1]] });
    expect(screen.getByText("Nothing added that we could find.")).toBeInTheDocument();
    expect(screen.getByText(LINE)).toBeInTheDocument();
  });

  it.each([
    ["before the check has run", { faithfulness: null }, 1],
    ["on the last page", { faithfulness }, null],
  ])("are not there %s, and the passage is", (_, book, pageNumber) => {
    show(book, pageNumber);
    expect(screen.queryByText("Added to the Bible passage")).not.toBeInTheDocument();
    expect(screen.queryByText(LINE)).not.toBeInTheDocument();
    expect(button("Read the passage")).toBeInTheDocument();
  });

  it("are nothing for a character-building story", () => {
    expect(show({ kind: "character", faithfulness: [] }).container).toBeEmptyDOMElement();
  });
});

describe("the passage", () => {
  const passage = {
    status: "found",
    reference: "Luke 15:3-7",
    bible: "World English Bible",
    text: "He told them this parable.",
    absent: [],
  };

  it("opens in its place, closes, and is asked for once", async () => {
    readPassage.mockResolvedValue(passage);
    show();
    await userEvent.click(button("Read the passage"));
    expect(readPassage).toHaveBeenCalledExactlyOnceWith({ bookId: BOOK_ID });
    expect(screen.getByText(passage.text)).toBeInTheDocument();
    expect(screen.getByText("Luke 15:3-7")).toBeInTheDocument();
    expect(screen.getByText("World English Bible")).toBeInTheDocument();

    await userEvent.click(button("Close"));
    expect(screen.queryByText(passage.text)).not.toBeInTheDocument();
    expect(button("Read the passage")).toHaveFocus();
    await userEvent.click(button("Read the passage"));
    expect(screen.getByText(passage.text)).toBeInTheDocument();
    expect(readPassage).toHaveBeenCalledOnce();
  });

  it("names the verses this Bible does not have", async () => {
    readPassage.mockResolvedValue({ ...passage, absent: ["Luke 17:36"] });
    show();
    await userEvent.click(button("Read the passage"));
    expect(screen.getByText("Not in this Bible: Luke 17:36")).toBeInTheDocument();
  });

  it.each([
    ["not_found", "We could not find this book's Bible passage."],
    ["error", "Something went wrong. Try again."],
  ])("says %s, and can be asked for again", async (status, says) => {
    readPassage.mockResolvedValueOnce({ status }).mockResolvedValueOnce(passage);
    show();
    await userEvent.click(button("Read the passage"));
    expect(screen.getByRole("alert")).toHaveTextContent(says);
    await userEvent.click(button("Read the passage"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(passage.text)).toBeInTheDocument();
  });
});
