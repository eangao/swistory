/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { Alert } from "./alert";

afterEach(cleanup);

describe("Alert", () => {
  it("is an alert in the danger colour by default", () => {
    render(<Alert>That code did not work.</Alert>);

    expect(screen.getByRole("alert")).toHaveTextContent("That code did not work.");
    expect(screen.getByRole("alert")).toHaveClass("text-swi-danger", "border-swi-danger");
  });

  it("is a status when it is a notice", () => {
    render(<Alert tone="notice">We sent a code.</Alert>);

    expect(screen.getByRole("status")).toHaveTextContent("We sent a code.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets a class passed in win", () => {
    render(<Alert className="p-2">No.</Alert>);

    expect(screen.getByRole("alert")).toHaveClass("p-2");
    expect(screen.getByRole("alert")).not.toHaveClass("px-4");
  });
});
