import type { MockInstance } from "vitest";
import { sendEmailCode, verifyEmailCode } from "./email-code";

const signInWithOtp = vi.fn();
const verifyOtp = vi.fn();
vi.mock("./supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signInWithOtp, verifyOtp } }),
}));

const email = "grown-up@example.com";
let logged: MockInstance;

beforeEach(() => {
  vi.clearAllMocks();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

const log = () => JSON.stringify(logged.mock.calls);

describe("sendEmailCode", () => {
  it("asks for a code, making the sign in record for a new email", async () => {
    signInWithOtp.mockResolvedValue({ error: null });

    await expect(sendEmailCode({ email, captchaToken: "captcha" })).resolves.toBe("ok");
    expect(signInWithOtp).toHaveBeenCalledWith({
      email,
      options: { shouldCreateUser: true, captchaToken: "captcha" },
    });
  });

  it.each([
    ["over_email_send_rate_limit", "rate_limited"],
    ["over_request_rate_limit", "rate_limited"],
    ["captcha_failed", "captcha_failed"],
  ])("reads %s as %s", async (code, expected) => {
    signInWithOtp.mockResolvedValue({ error: { code, message: "no" } });

    await expect(sendEmailCode({ email })).resolves.toBe(expected);
    expect(logged).not.toHaveBeenCalled();
  });

  it("logs anything else by code and message, without the email address", async () => {
    signInWithOtp.mockResolvedValue({
      error: { code: "unexpected_failure", message: `Error sending mail to ${email}` },
    });

    await expect(sendEmailCode({ email })).resolves.toBe("send_failed");
    expect(log()).toContain("unexpected_failure");
    expect(log()).toContain("Error sending mail to");
    expect(log()).not.toContain("@example.com");
  });

  it("reads a thrown error as send_failed, and logs it without the email address", async () => {
    signInWithOtp.mockRejectedValue(new Error(`network down for <${email}>`));

    await expect(sendEmailCode({ email })).resolves.toBe("send_failed");
    expect(log()).toContain("network down");
    expect(log()).not.toContain("@example.com");
  });
});

describe("verifyEmailCode", () => {
  const input = { email, code: "123456" };

  it("checks the code and starts the session", async () => {
    verifyOtp.mockResolvedValue({ error: null });

    await expect(verifyEmailCode(input)).resolves.toBe("ok");
    expect(verifyOtp).toHaveBeenCalledWith({ email, token: "123456", type: "email" });
  });

  it.each([
    ["otp_expired", "code_invalid"],
    ["over_email_send_rate_limit", "rate_limited"],
    ["over_request_rate_limit", "rate_limited"],
  ])("reads %s as %s", async (code, expected) => {
    verifyOtp.mockResolvedValue({ error: { code, message: "no" } });

    await expect(verifyEmailCode(input)).resolves.toBe(expected);
    expect(logged).not.toHaveBeenCalled();
  });

  it("reads anything unexpected as code_invalid, and logs it", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "unexpected_failure", message: `no ${email}` } });

    await expect(verifyEmailCode(input)).resolves.toBe("code_invalid");
    expect(log()).toContain("unexpected_failure");
    expect(log()).not.toContain("@example.com");
  });

  it("reads a thrown error as code_invalid, and logs it", async () => {
    verifyOtp.mockRejectedValue(new Error("network down"));

    await expect(verifyEmailCode(input)).resolves.toBe("code_invalid");
    expect(log()).toContain("network down");
    expect(log()).not.toContain("123456");
  });
});
