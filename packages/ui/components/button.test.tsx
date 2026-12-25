/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

afterEach(cleanup);

describe("Button", () => {
  it("is a button with its label", () => {
    render(<Button>Make a story book</Button>);

    const button = screen.getByRole("button", { name: "Make a story book" });
    expect(button).toHaveAttribute("data-slot", "button");
    expect(button).toHaveAttribute("type", "button");
  });

  it("is the mock's main button by default: a blue pill a finger can press", () => {
    render(<Button>Go</Button>);

    const button = screen.getByRole("button");
    expect(button).toHaveClass("bg-swi-primary", "text-swi-primary-fg", "rounded-swi-pill", "min-h-swi-touch");
  });

  // outline-none also sets the outline's style to none, so the ring has to name a style again.
  it("draws its focus outline", () => {
    render(<Button>Go</Button>);

    expect(screen.getByRole("button")).toHaveClass("focus-visible:outline-solid", "focus-visible:outline-2");
  });

  it.each([
    ["outline", "border-swi-primary"],
    ["ghost", "text-swi-primary"],
    ["accent", "bg-swi-accent"],
  ] as const)("the %s look carries %s", (variant, expected) => {
    render(<Button variant={variant}>Go</Button>);

    expect(screen.getByRole("button")).toHaveClass(expected);
    expect(screen.getByRole("button")).not.toHaveClass("bg-swi-primary");
  });

  it("lets a class passed in win", () => {
    render(<Button className="bg-swi-success">Go</Button>);

    expect(screen.getByRole("button")).toHaveClass("bg-swi-success");
    expect(screen.getByRole("button")).not.toHaveClass("bg-swi-primary");
  });

  it("calls onClick when pressed", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);

    await userEvent.click(screen.getByRole("button"));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does nothing when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Go
      </Button>,
    );

    await userEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button")).toBeDisabled();
    expect(onClick).not.toHaveBeenCalled();
  });
});
