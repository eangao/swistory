/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Field } from "./field";
import { Input } from "./input";

afterEach(cleanup);

function EmailField(props: { hint?: string; error?: string | null; className?: string }) {
  return (
    <Field label="Email" {...props}>
      {({ id, describedBy, invalid }) => <Input id={id} aria-describedby={describedBy} aria-invalid={invalid} />}
    </Field>
  );
}

describe("Field", () => {
  it("has a label that focuses its input when pressed", async () => {
    render(<EmailField />);

    await userEvent.click(screen.getByText("Email"));

    expect(screen.getByRole("textbox", { name: "Email" })).toHaveFocus();
  });

  it("describes nothing and is not invalid with no hint or error", () => {
    render(<EmailField error={null} />);

    const input = screen.getByRole("textbox");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(input).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("puts the hint in the input's description", () => {
    render(<EmailField hint="We send a code here." />);

    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("We send a code here.");
    expect(screen.getByRole("textbox")).toBeValid();
  });

  it("announces an error and adds it to the description after the hint", () => {
    render(<EmailField hint="We send a code here." error="Enter your email." />);

    expect(screen.getByRole("alert")).toHaveTextContent("Enter your email.");
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("We send a code here. Enter your email.");
    expect(screen.getByRole("textbox")).toBeInvalid();
  });

  it("gives two fields their own ids", () => {
    render(
      <>
        <EmailField hint="One" />
        <EmailField hint="Two" />
      </>,
    );

    const [first, second] = screen.getAllByRole("textbox");
    expect(first?.id).not.toBe(second?.id);
    expect(second).toHaveAccessibleDescription("Two");
  });

  it("lets a class passed in win", () => {
    const { container } = render(<EmailField className="gap-4" />);

    expect(container.firstChild).toHaveClass("gap-4");
    expect(container.firstChild).not.toHaveClass("gap-1.5");
  });
});
