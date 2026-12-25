/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { sampleBook } from "@swistory/story-engine/sample/book";
import SamplePage from "./page";

afterEach(cleanup);

describe("the sample book's page", () => {
  it("shows the whole book with no session, and no creator header", async () => {
    render(await SamplePage());

    expect(screen.getByRole("heading", { level: 1, name: sampleBook.title })).toBeInTheDocument();
    for (const page of sampleBook.pages) expect(screen.getByText(page.text)).toBeInTheDocument();
    expect(screen.getAllByText(/Luke 15:3-7/)).toHaveLength(2);
    const questions = within(screen.getByRole("list", { name: "Talk about it" })).getAllByRole("listitem");
    expect(questions.map((item) => item.textContent)).toEqual(sampleBook.questions);
    expect(screen.getByRole("heading", { name: "The End" })).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
  });

  it("serves every picture from the sample file route, named by its page", async () => {
    render(await SamplePage());

    const pictures = screen.getAllByRole("img");
    expect(pictures.map((each) => each.getAttribute("src"))).toEqual([
      "/sample-files/cover.png",
      ...sampleBook.pages.map((page) => `/sample-files/page-${page.pageNumber}.png`),
    ]);
    expect(pictures.map((each) => each.getAttribute("alt"))).toEqual([
      `Cover of ${sampleBook.title}`,
      ...sampleBook.pages.map((page) => `Picture for page ${page.pageNumber}`),
    ]);
  });

  it("never shows a drawing prompt", async () => {
    const { container } = render(await SamplePage());

    for (const each of [sampleBook.cover, ...sampleBook.pages]) {
      expect(container.innerHTML).not.toContain(each.illustrationPrompt);
    }
  });

  it("goes back to the landing page", async () => {
    render(await SamplePage());

    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute("href", "/");
  });
});
