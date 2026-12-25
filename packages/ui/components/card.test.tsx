/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { Card } from "./card";

afterEach(cleanup);

describe("Card", () => {
  it("is a surface with the mock's line and corners", () => {
    render(<Card>Account</Card>);

    const card = screen.getByText("Account");
    expect(card.tagName).toBe("DIV");
    expect(card).toHaveClass("bg-swi-surface", "rounded-swi-card", "border-(length:--swi-border-width)");
  });

  it("can be a section", () => {
    render(
      <Card as="section" aria-label="Account">
        Signed in
      </Card>,
    );

    expect(screen.getByRole("region", { name: "Account" })).toHaveTextContent("Signed in");
  });

  it("can be a list item", () => {
    render(
      <ul>
        <Card as="li">A book</Card>
      </ul>,
    );

    expect(screen.getByRole("listitem")).toHaveTextContent("A book");
  });

  it("lets a class passed in win", () => {
    render(<Card className="p-3.5">Account</Card>);

    expect(screen.getByText("Account")).toHaveClass("p-3.5");
    expect(screen.getByText("Account")).not.toHaveClass("p-6");
  });
});
