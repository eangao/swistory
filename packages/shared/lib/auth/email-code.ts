import "server-only";
import { logAuthFailure } from "./log-failure";
import { createSupabaseServerClient } from "./supabase-server";

export type SendCodeResult = "ok" | "captcha_failed" | "rate_limited" | "send_failed";
export type VerifyCodeResult = "ok" | "code_invalid" | "rate_limited";

const RATE_LIMITS = new Set(["over_email_send_rate_limit", "over_request_rate_limit"]);

/** Sends a six digit code, making the sign in record if the email is new. */
export async function sendEmailCode({
  email,
  captchaToken,
}: {
  email: string;
  captchaToken?: string;
}): Promise<SendCodeResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, captchaToken },
    });

    if (!error) return "ok";
    if (error.code && RATE_LIMITS.has(error.code)) return "rate_limited";
    if (error.code === "captcha_failed") return "captcha_failed";
    logAuthFailure("Sending a sign in code", error);
  } catch (error) {
    logAuthFailure("Sending a sign in code", error);
  }

  return "send_failed";
}

/** Starts the session. Supabase reports a wrong code and an expired one alike. */
export async function verifyEmailCode({ email, code }: { email: string; code: string }): Promise<VerifyCodeResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });

    if (!error) return "ok";
    if (error.code && RATE_LIMITS.has(error.code)) return "rate_limited";
    if (error.code !== "otp_expired") logAuthFailure("Checking a sign in code", error);
  } catch (error) {
    logAuthFailure("Checking a sign in code", error);
  }

  return "code_invalid";
}
