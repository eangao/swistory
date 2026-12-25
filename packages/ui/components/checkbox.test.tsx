/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "./checkbox";

afterEach(cleanup);

function inForm(children: React.ReactNode) {
  render(<form aria-label="Form">{children}</form>);
  const form = screen.getByRole<HTMLFormElement>("form");
  return () => new FormData(form).get("agree");
}

describe("Checkbox", () => {
  it("toggles by click, and submits its name as on only while on", async () => {
    const sent = inForm(<Checkbox name="agree" aria-label="Agree" />);
    const control = screen.getByRole("checkbox", { name: "Agree" });
    expect(control).not.toBeChecked();
    expect(sent()).toBeNull();

    await userEvent.click(control);
    expect(control).toBeChecked();
    expect(sent()).toBe("on");

    await userEvent.click(control);
    expect(control).not.toBeChecked();
    expect(sent()).toBeNull();
  });

  it("is named by the label around it, and toggles when its words are pressed", async () => {
    const sent = inForm(
      <label>
        <Checkbox name="agree" />I agree to the <a href="#terms">terms</a>
      </label>,
    );

    await userEvent.click(screen.getByText(/I agree to the/));

    expect(screen.getByRole("checkbox", { name: "I agree to the terms" })).toBeChecked();
    expect(sent()).toBe("on");
  });

  it("does not toggle when a link in its label is pressed", async () => {
    const sent = inForm(
      <label>
        <Checkbox name="agree" />I agree to the <a href="#terms">terms</a>
      </label>,
    );

    // fireEvent, not userEvent: userEvent ticks the box even for a link, which no browser does.
    fireEvent.click(screen.getByRole("link", { name: "terms" }));

    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(sent()).toBeNull();
  });

  it("toggles by Space", async () => {
    const sent = inForm(<Checkbox name="agree" aria-label="Agree" />);

    await userEvent.tab();
    await userEvent.keyboard(" ");

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(sent()).toBe("on");
  });

  it("is a target a finger can press, and lets a class passed in win", () => {
    render(<Checkbox aria-label="Agree" className="rounded-none" />);

    const control = screen.getByRole("checkbox");
    expect(control.className).toMatch(/(min-h|size)-swi-touch/);
    expect(control).toHaveClass("rounded-none");
  });

  it("shows a tick only while ticked", async () => {
    render(<Checkbox aria-label="Agree" />);
    const control = screen.getByRole("checkbox");
    expect(control.querySelector("svg")).toBeNull();

    await userEvent.click(control);

    expect(control.querySelector("svg")).not.toBeNull();
  });

  // outline-none also sets the outline's style to none, so the ring has to name a style again.
  it("draws its focus outline", () => {
    render(<Checkbox aria-label="Field" />);

    expect(screen.getByRole("checkbox")).toHaveClass("focus-visible:outline-solid", "focus-visible:outline-2");
  });
});
