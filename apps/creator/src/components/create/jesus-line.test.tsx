/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { JesusLine } from "./jesus-line";

afterEach(cleanup);

describe("JesusLine", () => {
  it.each([
    ["face", "Jesus is shown with a kind face. Change this in Settings."],
    ["no-face", "Jesus is shown without his face. Change this in Settings."],
    ["not-drawn", "Jesus is not drawn. Change this in Settings."],
  ] as const)("says the choice %s, and where to change it", (jesus, words) => {
    const { container } = render(<JesusLine jesus={jesus} />);

    expect(container).toHaveTextContent(new RegExp(`^${words.replaceAll(".", "\\.")}$`));
    expect(screen.getByRole("link", { name: "Change this in Settings." })).toHaveAttribute("href", "/settings");
  });
});
