/** @vitest-environment jsdom */
import { useRef, type RefObject } from "react";
import { cleanup, configure, render, screen } from "@testing-library/react";
import { useFocusAfter } from "./use-focus-after";

function Part({ next }: { next: RefObject<HTMLElement | null> }) {
  return (
    <div ref={useFocusAfter(next)}>
      <button>Go</button>
    </div>
  );
}

function Screen({ isThere, isNextFirst }: { isThere: boolean; isNextFirst: boolean }) {
  const next = useRef<HTMLParagraphElement>(null);
  const line = (
    <p key="next" ref={next} tabIndex={-1}>
      Next
    </p>
  );
  return (
    <>
      {isNextFirst && line}
      {isThere && <Part next={next} />}
      {!isNextFirst && line}
      <button>Elsewhere</button>
    </>
  );
}

afterEach(() => {
  cleanup();
  configure({ reactStrictMode: false });
});

describe.each([
  ["before", true],
  ["after", false],
])("with the next place %s the part", (_, isNextFirst) => {
  it.each([false, true])("moves focus there when the part goes with it (strict mode: %s)", (reactStrictMode) => {
    configure({ reactStrictMode });
    const { rerender } = render(<Screen isThere isNextFirst={isNextFirst} />);
    screen.getByRole("button", { name: "Go" }).focus();
    rerender(<Screen isThere={false} isNextFirst={isNextFirst} />);
    expect(screen.getByText("Next")).toHaveFocus();
  });

  it("leaves focus that is elsewhere", () => {
    const { rerender } = render(<Screen isThere isNextFirst={isNextFirst} />);
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    elsewhere.focus();
    rerender(<Screen isThere={false} isNextFirst={isNextFirst} />);
    expect(elsewhere).toHaveFocus();
  });
});
