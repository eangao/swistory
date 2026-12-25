/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Input } from "./input";

afterEach(cleanup);

describe("Input", () => {
  it("is a text box a finger can press, and takes what is typed", async () => {
    render(<Input aria-label="Email" type="email" />);

    const input = screen.getByRole("textbox", { name: "Email" });
    await userEvent.type(input, "a@example.com");

    expect(input).toHaveValue("a@example.com");
    expect(input).toHaveClass("min-h-swi-touch", "rounded-swi-field", "border-swi-border-strong");
  });

  it("takes the danger border when it is invalid", () => {
    render(<Input aria-label="Email" aria-invalid />);

    expect(screen.getByRole("textbox")).toBeInvalid();
    expect(screen.getByRole("textbox")).toHaveClass("aria-invalid:border-swi-danger");
  });

  it("lets a class passed in win", () => {
    render(<Input aria-label="Email" className="bg-swi-track" />);

    expect(screen.getByRole("textbox")).toHaveClass("bg-swi-track");
    expect(screen.getByRole("textbox")).not.toHaveClass("bg-swi-surface");
  });

  // outline-none also sets the outline's style to none, so the ring has to name a style again.
  it("draws its focus outline", () => {
    render(<Input aria-label="Field" />);

    expect(screen.getByRole("textbox")).toHaveClass("focus-visible:outline-solid", "focus-visible:outline-2");
  });
});
