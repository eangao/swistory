/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoogleButton } from "./google-button";

const signInWithGoogle = vi.fn();
vi.mock("@/server/sign-in-actions", () => ({ signInWithGoogle: (form: FormData) => signInWithGoogle(form) }));

afterEach(cleanup);
beforeEach(() => {
  signInWithGoogle.mockReset().mockResolvedValue(undefined);
});

const google = () => screen.getByRole("button", { name: "Continue with Google" });

describe("GoogleButton", () => {
  it("posts the return path to the action, and is disabled meanwhile", async () => {
    let done = () => {};
    signInWithGoogle.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    render(<GoogleButton next="/settings" inAppBrowser={false} />);

    await userEvent.click(google());
    await waitFor(() => expect(google()).toBeDisabled());
    expect(Object.fromEntries(signInWithGoogle.mock.calls[0]![0] as FormData)).toEqual({ next: "/settings" });

    done();
    await waitFor(() => expect(google()).toBeEnabled());
  });

  it("copies the page's address and says so", async () => {
    const user = userEvent.setup();
    render(<GoogleButton next="/books" inAppBrowser />);

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(await navigator.clipboard.readText()).toBe(window.location.href);
    expect(screen.getByRole("status")).toHaveTextContent("Link copied.");
  });

  it("says so when the link cannot be copied", async () => {
    const user = userEvent.setup();
    render(<GoogleButton next="/books" inAppBrowser />);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("not allowed"));

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(screen.getByRole("status")).toHaveTextContent("We could not copy the link. Copy it from the address bar.");
  });

  it("brings the button back on Show Google anyway", async () => {
    render(<GoogleButton next="/books" inAppBrowser />);
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Show Google anyway" }));

    expect(google()).toBeInTheDocument();
    expect(screen.queryByText("Open this page in Chrome or Safari to use Google.")).toBeNull();
  });
});
