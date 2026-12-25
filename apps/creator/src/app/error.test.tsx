/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ErrorPage from "./error";
import NotFound from "./not-found";

afterEach(cleanup);

describe("the error page", () => {
  it("offers to try again, and never shows the error's own words", async () => {
    const retry = vi.fn();
    const { container } = render(<ErrorPage error={new Error("relation accounts is missing")} unstable_retry={retry} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(container.textContent).not.toContain("relation accounts");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("the not found page", () => {
  it("says so, with a way to the start", () => {
    render(<NotFound />);

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the start" })).toHaveAttribute("href", "/");
  });
});
