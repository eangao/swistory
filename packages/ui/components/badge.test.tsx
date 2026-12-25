/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { Badge } from "./badge";

afterEach(cleanup);

describe("Badge", () => {
  it.each([
    [undefined, "bg-swi-track", "text-swi-ink"],
    ["neutral", "bg-swi-track", "text-swi-ink"],
    ["success", "bg-swi-success-tint", "text-swi-success"],
    ["warning", "bg-swi-accent-tint", "text-swi-warning-ink"],
    ["accent", "bg-swi-accent-soft", "text-swi-accent-ink"],
  ] as const)("the %s tone is %s with %s", (tone, background, text) => {
    render(<Badge tone={tone}>Ready</Badge>);

    expect(screen.getByText("Ready")).toHaveClass(background, text, "rounded-swi-pill");
  });

  it("is a span that lets a class passed in win", () => {
    render(<Badge className="bg-swi-surface">Ready</Badge>);

    const badge = screen.getByText("Ready");
    expect(badge.tagName).toBe("SPAN");
    expect(badge).toHaveClass("bg-swi-surface");
    expect(badge).not.toHaveClass("bg-swi-track");
  });
});
