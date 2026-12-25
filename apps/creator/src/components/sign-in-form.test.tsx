/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import { Boundary } from "@/testing/boundary";
import { SignInForm } from "./sign-in-form";

const requestEmailCode = vi.fn();
const verifyEmailCode = vi.fn();
vi.mock("@/server/sign-in-actions", () => ({
  requestEmailCode: (input: unknown) => requestEmailCode(input),
  verifyEmailCode: (input: unknown) => verifyEmailCode(input),
  signInWithGoogle: vi.fn(),
}));

const EMAIL = "grown.up@example.com";
const SENT = `We sent a 6 digit code to ${EMAIL}. It works for 10 minutes.`;
const CHECKING = "Checking your browser before we send a code…";

const reset = vi.fn();
let widget: { callback: (token: string) => void; "expired-callback": () => void; "error-callback": () => void };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete window.turnstile;
});
beforeEach(() => {
  reset.mockReset();
  requestEmailCode.mockReset().mockResolvedValue({ status: "code_sent", email: EMAIL });
  verifyEmailCode.mockReset().mockResolvedValue({ status: "error", code: "code_invalid" });
});

const form = (siteKey: string | null = null) =>
  render(<SignInForm next="/settings" siteKey={siteKey} inAppBrowser={false} />);

const email = () => screen.getByLabelText("Email");
const code = () => screen.getByLabelText("Code");
const send = () => screen.getByRole("button", { name: "Email me a code" });
const signIn = () => screen.getByRole("button", { name: "Sign in" });
const resend = () => screen.getByRole("button", { name: /^Resend code/ });

async function toCodeStep() {
  await userEvent.type(email(), `${EMAIL}{enter}`);
  await screen.findByText(SENT);
}

// Held, it stays focusable, so it says so through ARIA and not the `disabled` attribute.
const expectHeld = () => expect(resend()).toHaveAttribute("aria-disabled", "true");
const expectOpen = () => {
  expect(resend()).not.toHaveAttribute("aria-disabled", "true");
  expect(resend()).toBeEnabled();
};

/** The same, for a test that moves the clock: userEvent waits on real timers. */
async function toCodeStepNow() {
  fireEvent.change(email(), { target: { value: EMAIL } });
  await act(async () => void fireEvent.click(send()));
}

const wait = (seconds: number) => act(async () => void (await vi.advanceTimersByTimeAsync(seconds * 1000)));

describe("the email step", () => {
  it("sends the address on Enter and moves to the code step, the address never in the page's", async () => {
    const before = window.location.href;
    form();

    await toCodeStep();

    expect(requestEmailCode).toHaveBeenCalledWith({ email: EMAIL, captchaToken: undefined });
    expect(window.location.href).toBe(before);
  });

  it("gives no field a name, so no plain post can carry the address into one", async () => {
    form();
    expect(email()).not.toHaveAttribute("name");

    await toCodeStep();
    expect(code()).not.toHaveAttribute("name");
  });

  it("shows a bad address beside the field", async () => {
    requestEmailCode.mockResolvedValue({ status: "error", code: "invalid_email" });
    form();

    await userEvent.type(email(), "nope{enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address.");
    expect(email()).toHaveAttribute("aria-invalid", "true");
    expect(email()).toHaveAccessibleDescription("Enter a valid email address.");
  });

  it.each([
    ["captcha_failed", "We could not check that you are human. Try again."],
    ["rate_limited", "Too many tries. Wait a minute and try again."],
    ["send_failed", "We could not send the email. Please try again."],
  ])("shows %s without blaming the address", async (error, message) => {
    requestEmailCode.mockResolvedValue({ status: "error", code: error });
    form();

    await userEvent.type(email(), `${EMAIL}{enter}`);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(email()).not.toHaveAttribute("aria-invalid", "true");
    expect(send()).toBeEnabled();
  });

  it("keeps the address, and says so, when the send never answers", async () => {
    requestEmailCode.mockRejectedValue(new TypeError("Failed to fetch"));
    form();

    await userEvent.type(email(), `${EMAIL}{enter}`);

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not send the email. Please try again.");
    expect(email()).toHaveValue(EMAIL);
    expect(send()).toBeEnabled();
  });

  it("leaves a redirect from a send to Next", async () => {
    requestEmailCode.mockImplementation(async () => redirect("/books"));
    const caught = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary caught={caught}>
        <SignInForm next="/books" siteKey={null} inAppBrowser={false} />
      </Boundary>,
    );

    await userEvent.type(email(), `${EMAIL}{enter}`);

    await waitFor(() => expect(caught).toHaveBeenCalled());
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    log.mockRestore();
  });

  it("disables its button while the code is on its way", async () => {
    let arrive: (result: unknown) => void = () => {};
    requestEmailCode.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    form();

    await userEvent.type(email(), EMAIL);
    await userEvent.click(send());
    expect(send()).toBeDisabled();

    await act(async () => arrive({ status: "code_sent", email: EMAIL }));
    expect(screen.getByText(SENT)).toBeInTheDocument();
  });
});

describe("the code step", () => {
  it("asks a phone for the six digits", async () => {
    form();
    await toCodeStep();

    expect(code()).toHaveAttribute("inputmode", "numeric");
    expect(code()).toHaveAttribute("autocomplete", "one-time-code");
  });

  it.each([
    [" 123456", "123456"],
    ["123 456", "123456"],
    ["1234567", "123456"],
    ["code: 98-76-54", "987654"],
  ])("keeps the six digits of a pasted %j", async (pasted, kept) => {
    form();
    await toCodeStep();

    await userEvent.paste(pasted);

    expect(code()).toHaveValue(kept);
  });

  it("keeps Resend focusable while held, and sends nothing when it is pressed", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();
    expectHeld();

    resend().focus();
    await act(async () => void fireEvent.click(resend()));
    expect(requestEmailCode).toHaveBeenCalledOnce();

    await wait(60);
    await act(async () => void fireEvent.click(resend()));
    expect(requestEmailCode).toHaveBeenCalledTimes(2);
    expectHeld();
    expect(resend()).not.toHaveAttribute("disabled");
    expect(resend()).toHaveFocus();
  });

  it("stays on the step, with the code, when the check never answers", async () => {
    verifyEmailCode.mockRejectedValue(new TypeError("Failed to fetch"));
    form();
    await toCodeStep();

    await userEvent.type(code(), "123456{enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not check the code. Try again.");
    expect(code()).toHaveValue("123456");
    expect(code()).not.toHaveAttribute("aria-invalid", "true");
    // The message can show a moment before the transition ends.
    await waitFor(() => expect(signIn()).toBeEnabled());
  });

  it("leaves the redirect of a correct code to Next", async () => {
    verifyEmailCode.mockImplementation(async () => redirect("/books"));
    const caught = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary caught={caught}>
        <SignInForm next="/books" siteKey={null} inAppBrowser={false} />
      </Boundary>,
    );
    await toCodeStep();

    await userEvent.type(code(), "123456{enter}");

    await waitFor(() => expect(caught).toHaveBeenCalled());
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    log.mockRestore();
  });

  it("signs in on Enter, with the return path", async () => {
    form();
    await toCodeStep();

    await userEvent.type(code(), "123456{enter}");

    expect(verifyEmailCode).toHaveBeenCalledWith({ email: EMAIL, code: "123456", next: "/settings" });
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is wrong or has expired.");
    expect(code()).toHaveAttribute("aria-invalid", "true");
    expect(code()).toHaveAccessibleDescription(`${SENT} That code is wrong or has expired.`);
  });

  it("shows too many tries without blaming the code", async () => {
    verifyEmailCode.mockResolvedValue({ status: "error", code: "rate_limited" });
    form();
    await toCodeStep();

    await userEvent.type(code(), "123456{enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many tries. Wait a minute and try again.");
    expect(code()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("disables Sign in while the code is checked", async () => {
    // Settled at the end: React holds every later transition open behind an unsettled one.
    let answer: (result: unknown) => void = () => {};
    verifyEmailCode.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    form();
    await toCodeStep();

    await userEvent.type(code(), "123456");
    await userEvent.click(signIn());

    expect(signIn()).toBeDisabled();
    await act(async () => answer({ status: "error", code: "code_invalid" }));
    expect(signIn()).toBeEnabled();
  });

  it("holds Resend for 60 seconds after each send, showing what is left", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();

    expectHeld();
    expect(resend()).toHaveTextContent("Resend code (60s)");
    await wait(1);
    expect(resend()).toHaveTextContent("Resend code (59s)");
    await wait(58);
    expectHeld();
    await wait(1);
    expectOpen();
    expect(resend()).toHaveTextContent(/^Resend code$/);

    await act(async () => void fireEvent.click(resend()));
    expect(requestEmailCode).toHaveBeenCalledTimes(2);
    expectHeld();
    expect(resend()).toHaveTextContent("Resend code (60s)");
  });

  it("counts from the time of the send, so a sleeping tab is not held longer", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();

    vi.setSystemTime(Date.now() + 90_000);
    await wait(1);

    expectOpen();
  });

  it("keeps Resend open, and says why, when the new send fails", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();
    await wait(60);
    requestEmailCode.mockResolvedValue({ status: "error", code: "send_failed" });

    await act(async () => void fireEvent.click(resend()));

    expect(screen.getByRole("alert")).toHaveTextContent("We could not send the email. Please try again.");
    expect(screen.getByText(SENT)).toBeInTheDocument();
    expectOpen();
  });

  it("moves to the code field, which is described by where the code went", async () => {
    form();
    expect(email()).not.toHaveFocus();

    await toCodeStep();

    expect(code()).toHaveFocus();
    expect(code()).toHaveAccessibleDescription(SENT);
  });

  it("puts focus back in the email field on Use a different email", async () => {
    form();
    await toCodeStep();

    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));

    expect(email()).toHaveFocus();
  });

  it("holds Use a different email while a new code is on its way", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();
    await wait(60);
    let arrive: (result: unknown) => void = () => {};
    requestEmailCode.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const other = () => screen.getByRole("button", { name: "Use a different email" });

    await act(async () => void fireEvent.click(resend()));
    expect(other()).toBeDisabled();

    await act(async () => arrive({ status: "code_sent", email: EMAIL }));
    expect(other()).toBeEnabled();
  });

  it("announces each new code, and not the first, emptying the code field", async () => {
    vi.useFakeTimers();
    form();
    await toCodeStepNow();
    const news = screen.getByRole("status");
    expect(news).toBeEmptyDOMElement();

    for (let round = 0; round < 2; round++) {
      await wait(60);
      fireEvent.change(code(), { target: { value: "111111" } });
      let arrive: (result: unknown) => void = () => {};
      requestEmailCode.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
      await act(async () => void fireEvent.click(resend()));
      // Emptied first, or the same words a second time would say nothing.
      expect(news).toBeEmptyDOMElement();

      await act(async () => arrive({ status: "code_sent", email: EMAIL }));
      expect(news).toHaveTextContent(SENT);
      expect(code()).toHaveValue("");
    }
  });

  it("goes back on Use a different email, with the address kept", async () => {
    form();
    await toCodeStep();

    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));

    expect(email()).toHaveValue(EMAIL);
    expect(screen.queryByText(SENT)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the captcha", () => {
  const scripts = () => document.querySelectorAll('script[src*="turnstile"]');
  const render_ = vi.fn((_: HTMLElement, options: typeof widget) => {
    widget = options;
    return "widget-1";
  });
  const load = () => {
    window.turnstile = { render: render_, reset, remove: vi.fn() };
    act(() => void scripts()[0]!.dispatchEvent(new Event("load")));
  };

  beforeEach(() => {
    render_.mockClear();
    for (const script of scripts()) script.remove();
  });

  it("is nothing at all with no key", () => {
    form();

    expect(scripts()).toHaveLength(0);
    expect(screen.queryByText(CHECKING)).toBeNull();
    expect(send()).toBeEnabled();
  });

  it("keeps one status region, which the waiting words are put into and taken from", () => {
    form("site-key");
    const region = screen.getByRole("status");
    expect(region).toHaveTextContent(CHECKING);

    load();
    act(() => widget.callback("token-1"));
    expect(region).toBeInTheDocument();
    expect(region).toBeEmptyDOMElement();

    act(() => widget["expired-callback"]());
    expect(region).toHaveTextContent(CHECKING);
  });

  it("says so when the script cannot load, and asks for it again on the next visit", () => {
    form("site-key");
    const first = scripts()[0]!;

    act(() => void first.dispatchEvent(new Event("error")));

    expect(screen.getByRole("alert")).toHaveTextContent("We could not check that you are human. Try again.");
    expect(screen.queryByText(CHECKING)).toBeNull();
    expect(send()).toBeDisabled();

    cleanup();
    form("site-key");
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]).not.toBe(first);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("holds the send button until a token arrives, and again when it expires or errors", () => {
    form("site-key");
    expect(send()).toBeDisabled();
    expect(screen.getByText(CHECKING)).toBeInTheDocument();

    load();
    expect(render_).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ sitekey: "site-key" }));
    act(() => widget.callback("token-1"));
    expect(send()).toBeEnabled();
    expect(screen.queryByText(CHECKING)).toBeNull();

    act(() => widget["expired-callback"]());
    expect(send()).toBeDisabled();

    act(() => widget.callback("token-2"));
    act(() => widget["error-callback"]());
    expect(send()).toBeDisabled();
  });

  it("sends the token, and resets the widget after each send", async () => {
    vi.useFakeTimers();
    form("site-key");
    load();
    expect(reset).not.toHaveBeenCalled();
    act(() => widget.callback("token-1"));

    await toCodeStepNow();
    expect(requestEmailCode).toHaveBeenCalledWith({ email: EMAIL, captchaToken: "token-1" });
    expect(reset).toHaveBeenCalledExactlyOnceWith("widget-1");
    expect(screen.getByText(CHECKING)).toBeInTheDocument();

    await wait(60);
    expectHeld();
    act(() => widget.callback("token-2"));
    expectOpen();

    await act(async () => void fireEvent.click(resend()));
    expect(requestEmailCode).toHaveBeenLastCalledWith({ email: EMAIL, captchaToken: "token-2" });
    expect(reset).toHaveBeenCalledTimes(2);
    expect(render_).toHaveBeenCalledOnce();
  });

  it("resets after a send that failed, since a token works once", async () => {
    requestEmailCode.mockResolvedValue({ status: "error", code: "send_failed" });
    form("site-key");
    load();
    act(() => widget.callback("token-1"));

    await userEvent.type(email(), `${EMAIL}{enter}`);

    await waitFor(() => expect(reset).toHaveBeenCalledOnce());
    expect(send()).toBeDisabled();
  });

  it("does not send on Enter while there is no token", async () => {
    form("site-key");

    await userEvent.type(email(), `${EMAIL}{enter}`);
    fireEvent.submit(email().closest("form")!);

    expect(requestEmailCode).not.toHaveBeenCalled();
  });

  it("adds the script once", () => {
    form("site-key");
    cleanup();
    form("site-key");

    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]).toHaveAttribute(
      "src",
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
    );
  });
});
