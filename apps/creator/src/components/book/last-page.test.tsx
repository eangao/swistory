/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetActions, saveBookQuestions, serverHas } from "@/testing/book-actions";
import { BOOK_ID, shownBook } from "@/testing/shown";
import { BookScreen } from "./book-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const box = (number: number) => screen.getByRole("textbox", { name: `Question ${number}` });
const boxes = () => screen.getAllByRole<HTMLTextAreaElement>("textbox").map(({ value }) => value);
const withQuestions = (...questions: string[]) => shownBook({ book: { questions } });
const open = async (shown = withQuestions("Why?", "Who?")) => {
  serverHas(shown);
  render(<BookScreen initial={shown} check={false} />);
  await press("Last page");
};

beforeEach(() => {
  resetActions();
  sessionStorage.clear();
});
afterEach(cleanup);

it("shows the closing verse with its words from the lookup, or its reference alone", async () => {
  const verse = { reference: "Luke 15:7", words: "There will be more joy in heaven.", bible: "World English Bible" };
  await open({ ...shownBook(), closingVerse: verse });
  expect(screen.getByText(verse.words)).toBeInTheDocument();
  expect(screen.getByText("Luke 15:7 · World English Bible")).toBeInTheDocument();
  cleanup();

  await open({ ...shownBook(), closingVerse: { ...verse, words: null } });
  expect(screen.getByText("Luke 15:7 · World English Bible")).toBeInTheDocument();
  cleanup();

  await open();
  expect(screen.queryByText("Closing verse")).not.toBeInTheDocument();
});

it("saves the questions that were changed, added, and removed", async () => {
  saveBookQuestions.mockResolvedValue({ status: "saved" });
  await open();
  expect(screen.queryByRole("button", { name: "Save questions" })).not.toBeInTheDocument();
  await userEvent.type(box(1), " Say more. ");
  await press("Add a question");
  expect(box(3)).toHaveFocus();
  expect(button("Save questions")).toBeDisabled();
  expect(screen.getByText("Write a question, or remove it")).toBeInTheDocument();
  await userEvent.type(box(3), "Where?");
  await press("Remove question 2");
  expect(box(2)).toHaveFocus();

  serverHas(withQuestions("Why? Say more.", "Where?"));
  await press("Save questions");
  expect(saveBookQuestions).toHaveBeenCalledExactlyOnceWith({
    bookId: BOOK_ID,
    questions: ["Why? Say more.", "Where?"],
  });
  expect(boxes()).toEqual(["Why? Say more.", "Where?"]);
  expect(screen.getByText("Saved")).toBeInTheDocument();
});

it("holds one to five", async () => {
  await open(withQuestions("1", "2", "3", "4"));
  await press("Add a question");
  expect(screen.queryByRole("button", { name: "Add a question" })).not.toBeInTheDocument();
  cleanup();
  sessionStorage.clear();

  await open(withQuestions("1"));
  expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
});

it("keeps them through another page, holds the approval of all, and puts them back", async () => {
  await open();
  await userEvent.type(box(1), "!");
  await press("Page 1, To check");
  expect(button("Approve all and open book")).toBeDisabled();
  await press("Last page");
  expect(boxes()).toEqual(["Why?!", "Who?"]);
  await press("Put back the questions");
  expect(boxes()).toEqual(["Why?", "Who?"]);
  expect(button("Approve all and open book")).toBeEnabled();
});

it.each([
  [{ status: "refused", reason: "Not for children." }, "Not for children."],
  [{ status: "look_again" }, "This book changed. Please look again."],
])("says why they were not saved: %o", async (answer, says) => {
  saveBookQuestions.mockResolvedValue(answer);
  await open();
  await userEvent.type(box(1), "!");
  await press("Save questions");
  expect(screen.getByRole("alert")).toHaveTextContent(says);
  expect(boxes()).toEqual(["Why?!", "Who?"]);
});
