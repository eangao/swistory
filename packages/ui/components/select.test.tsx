/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select } from "./select";

afterEach(cleanup);

function Translation({ className }: { className?: string }) {
  return (
    <form aria-label="Form">
      <label htmlFor="translation">Translation</label>
      <Select id="translation" name="translation" className={className}>
        <option value="web">World English Bible</option>
        <option value="kjv">King James Version</option>
      </Select>
    </form>
  );
}

describe("Select", () => {
  it("is a native select that submits the choice", async () => {
    render(<Translation />);
    const select = screen.getByRole("combobox", { name: "Translation" });
    expect(select.tagName).toBe("SELECT");

    await userEvent.selectOptions(select, "kjv");

    expect(new FormData(screen.getByRole<HTMLFormElement>("form")).get("translation")).toBe("kjv");
  });

  it("is a target a finger can press, and lets a class passed in win", () => {
    render(<Translation className="bg-swi-track" />);

    const select = screen.getByRole("combobox");
    expect(select).toHaveClass("min-h-swi-touch", "bg-swi-track");
    expect(select).not.toHaveClass("bg-swi-surface");
  });
});
