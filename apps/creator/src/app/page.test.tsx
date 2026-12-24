/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import HomePage from "./page";

afterEach(cleanup);

describe("the placeholder page", () => {
  it("says what swiStory is, in the mock's words", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Story books for your child, made from your idea" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/You check every page before your child sees it\./)).toBeInTheDocument();
  });

  it("carries the name", () => {
    render(<HomePage />);

    expect(within(screen.getByRole("banner")).getByText("swiStory")).toBeInTheDocument();
  });

  it("says it is still being built", () => {
    render(<HomePage />);

    expect(screen.getByText("We are building this")).toBeInTheDocument();
  });

  it("lists the four steps, with a story plan and not a story prompt", () => {
    render(<HomePage />);

    const steps = within(screen.getByRole("list", { name: "How it works" })).getAllByRole("listitem");
    expect(steps.map((step) => within(step).getByRole("heading", { level: 3 }).textContent)).toEqual([
      "Tell us your idea",
      "We write the story plan",
      "Check every page",
      "Read, download or watch",
    ]);
    expect(document.body.textContent).not.toMatch(/story prompt/i);
  });

  it("links nowhere, because no other page exists yet", () => {
    render(<HomePage />);

    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("drops the old tagline and disclaimer, which item 3 decides", () => {
    render(<HomePage />);

    expect(document.body.textContent).not.toMatch(/Imagine it/);
    expect(document.body.textContent).not.toMatch(/Users are responsible/);
  });
});
