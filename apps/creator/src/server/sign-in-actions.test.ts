import { redirectFrom } from "@/testing/navigation";
import { requestEmailCode, signInWithGoogle, verifyEmailCode } from "./sign-in-actions";

const sendEmailCode = vi.fn();
const checkCode = vi.fn();
const startGoogleSignIn = vi.fn();
const turnstileSiteKey = vi.fn();
vi.mock("@swistory/shared/auth/email-code", () => ({
  sendEmailCode: (...args: unknown[]) => sendEmailCode(...args),
  verifyEmailCode: (...args: unknown[]) => checkCode(...args),
}));
vi.mock("@swistory/shared/auth/google", () => ({
  startGoogleSignIn: (...args: unknown[]) => startGoogleSignIn(...args),
}));
vi.mock("@swistory/shared/env", () => ({ turnstileSiteKey: () => turnstileSiteKey() }));
vi.mock("./site-origin", () => ({ siteOrigin: () => "https://creator.example.com" }));
vi.mock("next/navigation", () => import("@/testing/navigation"));

const EMAIL = "grown.up@example.com";

beforeEach(() => {
  sendEmailCode.mockReset().mockResolvedValue("ok");
  checkCode.mockReset().mockResolvedValue("ok");
  startGoogleSignIn.mockReset().mockResolvedValue({ url: "https://accounts.example.com/go" });
  turnstileSiteKey.mockReset().mockReturnValue(null);
});

describe("requestEmailCode", () => {
  it.each(["not-an-address", "", `${"a".repeat(309)}@example.com`, 42, null, undefined])(
    "refuses %j and sends nothing",
    async (email) => {
      expect(await requestEmailCode({ email: email as string })).toEqual({ status: "error", code: "invalid_email" });
      expect(sendEmailCode).not.toHaveBeenCalled();
    },
  );

  it("refuses a press that brought nothing at all", async () => {
    expect(await requestEmailCode(null as never)).toEqual({ status: "error", code: "invalid_email" });
  });

  it("trims the address, sends the code, and says where", async () => {
    expect(await requestEmailCode({ email: `  ${EMAIL} ` })).toEqual({ status: "code_sent", email: EMAIL });
    expect(sendEmailCode).toHaveBeenCalledWith({ email: EMAIL, captchaToken: undefined });
  });

  it("passes no token on while the captcha is off", async () => {
    await requestEmailCode({ email: EMAIL, captchaToken: "stray" });

    expect(sendEmailCode).toHaveBeenCalledWith({ email: EMAIL, captchaToken: undefined });
  });

  it.each([undefined, "", "t".repeat(2049), 7])("with the captcha on, refuses the token %j", async (captchaToken) => {
    turnstileSiteKey.mockReturnValue("site-key");

    expect(await requestEmailCode({ email: EMAIL, captchaToken: captchaToken as string })).toEqual({
      status: "error",
      code: "captcha_failed",
    });
    expect(sendEmailCode).not.toHaveBeenCalled();
  });

  it("with the captcha on, passes the token on", async () => {
    turnstileSiteKey.mockReturnValue("site-key");

    await requestEmailCode({ email: EMAIL, captchaToken: "token" });
    expect(sendEmailCode).toHaveBeenCalledWith({ email: EMAIL, captchaToken: "token" });
  });

  it.each(["captcha_failed", "rate_limited", "send_failed"])("passes %s through", async (code) => {
    sendEmailCode.mockResolvedValue(code);

    expect(await requestEmailCode({ email: EMAIL })).toEqual({ status: "error", code });
  });
});

describe("verifyEmailCode", () => {
  const input = { email: EMAIL, code: "123456", next: "/settings" };

  it.each(["12345", "1234567", "12a456", "", " 12345"])("refuses the code %j without a call", async (code) => {
    expect(await verifyEmailCode({ ...input, code })).toEqual({ status: "error", code: "code_invalid" });
    expect(checkCode).not.toHaveBeenCalled();
  });

  it("refuses a bad address without a call", async () => {
    expect(await verifyEmailCode({ ...input, email: "nope" })).toEqual({ status: "error", code: "invalid_email" });
    expect(checkCode).not.toHaveBeenCalled();
  });

  it.each(["code_invalid", "rate_limited"])("passes %s through", async (code) => {
    checkCode.mockResolvedValue(code);

    expect(await verifyEmailCode(input)).toEqual({ status: "error", code });
  });

  it.each([
    ["/settings", "/settings"],
    ["//evil.com", "/books"],
    [undefined, "/books"],
  ])("goes on from %j to %s", async (next, path) => {
    expect(await redirectFrom(() => verifyEmailCode({ ...input, next: next as string }))).toBe(path);
    expect(checkCode).toHaveBeenCalledWith({ email: EMAIL, code: "123456" });
  });
});

describe("signInWithGoogle", () => {
  const form = (next?: string) => {
    const data = new FormData();
    if (next) data.set("next", next);
    return data;
  };

  it.each([
    ["/settings?tab=a", "%2Fsettings%3Ftab%3Da"],
    ["//evil.com", "%2Fbooks"],
    [undefined, "%2Fbooks"],
  ])("asks Google to come back and go on from %j", async (next, encoded) => {
    expect(await redirectFrom(() => signInWithGoogle(form(next)))).toBe("https://accounts.example.com/go");
    expect(startGoogleSignIn).toHaveBeenCalledWith({
      redirectTo: `https://creator.example.com/auth/callback?next=${encoded}`,
    });
  });

  it.each([
    ["/settings", "/sign-in?next=%2Fsettings&error=google_failed"],
    ["/books", "/sign-in?error=google_failed"],
    ["//evil.com", "/sign-in?error=google_failed"],
    [undefined, "/sign-in?error=google_failed"],
  ])("comes back to sign in from %j when Google cannot be started", async (next, path) => {
    startGoogleSignIn.mockResolvedValue(null);

    expect(await redirectFrom(() => signInWithGoogle(form(next)))).toBe(path);
  });
});
