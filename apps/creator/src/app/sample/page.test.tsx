/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { quietSound } from "@/testing/quiet-sound";
import SamplePage from "./page";

beforeEach(quietSound);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("the sample book's page", () => {
  it("opens at the cover with no session, no creator header, and the way back to the landing page", async () => {
    render(await SamplePage());

    expect(screen.getByRole("heading", { level: 1, name: sampleBook.title })).toBeInTheDocument();
    expect(screen.getByText(/Luke 15:3-7/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read to me" })).toBeInTheDocument();
    expect(document.querySelector('img[src="/sample-files/cover.png"]')).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
  });

  it("reads to the end, each picture from the sample file route, with no other books to offer", async () => {
    render(await SamplePage());
    await press("I will read it myself");

    for (const page of sampleBook.pages) {
      expect(document.querySelector("[data-scrolls] p")).toHaveTextContent(page.text);
      expect(document.querySelector(`img[src="/sample-files/page-${page.pageNumber}.png"]`)).toBeInTheDocument();
      await press("Next");
    }

    expect(screen.getByRole("heading", { name: "The End" })).toBeInTheDocument();
    const questions = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(questions.map((item) => item.textContent)).toEqual(sampleBook.questions);
    expect(screen.queryByRole("link", { name: "More books" })).not.toBeInTheDocument();
  });

  it("hands the browser the trimmed book only", async () => {
    const { book } = (await SamplePage()).props;

    expect(book).not.toHaveProperty("ownerId");
    expect(book).not.toHaveProperty("idea");
    expect(JSON.stringify(book)).not.toContain(sampleBook.cover.illustrationPrompt);
  });
});
