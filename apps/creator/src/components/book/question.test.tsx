/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Button } from "@swistory/ui/components/button";
import { Question, useQuestion } from "./question";

const button = (name: string) => screen.getByRole("button", { name });

afterEach(cleanup);

describe("Question", () => {
  function Asks({ onConfirm }: { onConfirm: () => void }) {
    const question = useQuestion();
    const [working, setWorking] = useState(false);
    if (!question.isOpen) return <Button {...question.opener}>Stop</Button>;
    return (
      <Question
        words="Stop it?"
        confirm="Yes, stop"
        dismiss="Keep going"
        working={working}
        onConfirm={() => {
          setWorking(true);
          onConfirm();
        }}
        onDismiss={question.close}
      >
        <p>Said between</p>
      </Question>
    );
  }

  it("is read first when it opens, and gives focus back when it is dismissed", async () => {
    render(<Asks onConfirm={vi.fn()} />);
    expect(button("Stop")).not.toHaveFocus();
    await userEvent.click(button("Stop"));

    expect(screen.getByText("Stop it?")).toHaveFocus();
    expect(screen.getByRole("group", { name: "Stop it?" })).toContainElement(screen.getByText("Said between"));
    await userEvent.click(button("Keep going"));
    expect(button("Stop")).toHaveFocus();
  });

  it("is confirmed once, and keeps focus while it works", async () => {
    const onConfirm = vi.fn();
    render(<Asks onConfirm={onConfirm} />);
    await userEvent.click(button("Stop"));
    await userEvent.click(button("Yes, stop"));
    await userEvent.click(button("Yes, stop"));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(button("Yes, stop")).toHaveFocus();
    expect(button("Yes, stop")).toHaveAttribute("aria-disabled", "true");
    expect(button("Keep going")).toBeDisabled();
  });
});
