/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CostButton } from "./cost-button";

const button = (name: string) => screen.getByRole("button", { name });

afterEach(cleanup);

describe("CostButton", () => {
  const cost = { credits: 2, kind: "picture" } as const;

  it("names the amount and the kind, and sends the cost it shows", async () => {
    const onPress = vi.fn();
    render(<CostButton label="Try again" free={false} cost={cost} onPress={onPress} />);
    await userEvent.click(button("Try again · 2 picture credits"));
    expect(onPress).toHaveBeenCalledExactlyOnceWith(cost);
  });

  it("says free, and sends no cost even when a price is known", async () => {
    const onPress = vi.fn();
    render(<CostButton label="Carry on" free cost={cost} onPress={onPress} />);
    await userEvent.click(button("Carry on · free"));
    expect(onPress).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("is off with its reason when the price is missing", () => {
    render(<CostButton label="Try again" free={false} cost={null} onPress={vi.fn()} />);
    expect(button("Try again")).toBeDisabled();
    expect(button("Try again")).toHaveAccessibleDescription("Prices are not set up yet");
  });

  it("is off when told, and takes no second press while it works, keeping focus", async () => {
    const onPress = vi.fn();
    const props = { label: "New picture", free: true, cost: null, onPress };
    const { rerender } = render(<CostButton {...props} disabled />);
    expect(button("New picture · free")).toBeDisabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    rerender(<CostButton {...props} />);
    button("New picture · free").focus();
    rerender(<CostButton {...props} working />);
    expect(button("New picture · free")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Starting...");
    await userEvent.click(button("New picture · free"));
    expect(onPress).not.toHaveBeenCalled();
  });
});
