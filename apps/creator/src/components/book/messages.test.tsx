/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { UnreachableLine } from "./messages";

afterEach(cleanup);

describe("UnreachableLine", () => {
  it("is there before its words", () => {
    const { rerender } = render(<UnreachableLine unreachable={false} />);
    const line = screen.getByRole("status");
    expect(line).toBeEmptyDOMElement();
    rerender(<UnreachableLine unreachable />);
    expect(line).toHaveTextContent("We cannot reach swiStories right now. Trying again.");
  });
});
