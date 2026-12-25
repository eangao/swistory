/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import SignInPage from "./page";

const configured = vi.fn();
const userAgent = vi.fn();
vi.mock("@swistory/shared/env", () => ({
  supabaseConfigured: () => configured(),
  turnstileSiteKey: () => null,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": userAgent() }),
}));
vi.mock("@/server/sign-in-actions", () => ({
  requestEmailCode: vi.fn(),
  verifyEmailCode: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

const CHROME = "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1";
const HINT = "Open this page in Chrome or Safari to use Google.";

afterEach(cleanup);
beforeEach(() => {
  configured.mockReturnValue(true);
  userAgent.mockReturnValue(CHROME);
});

type Query = Record<string, string | string[]>;
const page = async (query: Query = {}) => render(await SignInPage({ searchParams: Promise.resolve(query) }));

describe("the sign in page", () => {
  it("has its heading, its lines, and both ways in", async () => {
    await page();

    expect(screen.getByRole("heading", { level: 1, name: "Sign in to save your books" })).toBeInTheDocument();
    expect(screen.getByText("For grown-ups. Children do not need an account to read.")).toBeInTheDocument();
    expect(screen.getByText("New here? The same steps create your account. No password needed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Email me a code" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says under the card what will be asked, with both links", async () => {
    await page();

    const line = screen.getByText(/^By continuing you will be asked to accept our/);
    expect(line).toHaveTextContent("By continuing you will be asked to accept our Terms and Privacy Notice.");
    expect(within(line).getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
    expect(within(line).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute("href", "/privacy");
  });

  it.each([
    ["/settings", "/settings"],
    ["//evil.com", "/books"],
  ])("carries %s on as %s", async (next, carried) => {
    const { container } = await page({ next });

    expect(container.querySelector('input[name="next"]')).toHaveValue(carried);
  });

  it.each([
    ["invalid_email", "Enter a valid email address."],
    ["captcha_failed", "We could not check that you are human. Try again."],
    ["rate_limited", "Too many tries. Wait a minute and try again."],
    ["send_failed", "We could not send the email. Please try again."],
    ["code_invalid", "That code is wrong or has expired."],
    ["google_cancelled", "Google sign in was cancelled."],
    ["google_failed", "Google sign in did not work. Try again or use an email code."],
  ])("shows ?error=%s", async (error, message) => {
    await page({ error });

    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it.each([
    ["account_deleted", "Your account and your books have been deleted."],
    ["account_missing", "We could not load your account, so we signed you out. Sign in again."],
  ])("shows ?notice=%s", async (notice, message) => {
    await page({ notice });

    expect(screen.getByRole("status")).toHaveTextContent(message);
  });

  it.each([
    { error: "nonsense", notice: "nonsense" },
    { error: "constructor", notice: "toString" },
    { error: "account_deleted", notice: "google_failed" },
    { error: ["google_failed", "google_failed"], notice: ["account_deleted"] },
  ])("ignores %j", async (query) => {
    await page(query);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says so when sign in is not set up, and shows no form", async () => {
    configured.mockReturnValue(false);
    const { container } = await page();

    expect(screen.getByText("Sign in is not set up on this computer.")).toBeInTheDocument();
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each(["FBAN/FBIOS", "Instagram 300.0", "TikTok 33.0", "Line/13.0.0"])(
    "inside %s, gives the hint in place of Google",
    async (mark) => {
      userAgent.mockReturnValue(`${CHROME} ${mark}`);
      await page();

      expect(screen.getByText(HINT)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    },
  );

  it.each([CHROME, SAFARI])("shows no hint in %s", async (browser) => {
    userAgent.mockReturnValue(browser);
    await page();

    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
  });
});
