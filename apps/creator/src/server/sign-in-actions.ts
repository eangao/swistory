"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sendEmailCode, verifyEmailCode as checkEmailCode } from "@swistory/shared/auth/email-code";
import { startGoogleSignIn } from "@swistory/shared/auth/google";
import { turnstileSiteKey } from "@swistory/shared/env";
import type { SignInErrorCode } from "@/lib/sign-in-messages";
import { goTo } from "./go-to";
import { HOME, safeNext, withNext } from "./safe-next";
import { siteOrigin } from "./site-origin";

// Signed out entry points: no gate, so each checks what it is handed.

type Failure = { status: "error"; code: SignInErrorCode };

const emailSchema = z.string().trim().max(320).pipe(z.email());
const codeSchema = z.string().regex(/^\d{6}$/);
// The widget's tokens are 2048 characters at most.
const tokenSchema = z.string().min(1).max(2048);

const failure = (code: SignInErrorCode): Failure => ({ status: "error", code });

export async function requestEmailCode(input: {
  email: string;
  captchaToken?: string;
}): Promise<{ status: "code_sent"; email: string } | Failure> {
  const email = emailSchema.safeParse(input?.email);
  if (!email.success) return failure("invalid_email");

  let captchaToken: string | undefined;
  if (turnstileSiteKey()) {
    const token = tokenSchema.safeParse(input.captchaToken);
    if (!token.success) return failure("captcha_failed");
    captchaToken = token.data;
  }

  const sent = await sendEmailCode({ email: email.data, captchaToken });
  return sent === "ok" ? { status: "code_sent", email: email.data } : failure(sent);
}

/** Answers only when it fails: success redirects. */
export async function verifyEmailCode(input: { email: string; code: string; next: string }): Promise<Failure> {
  const email = emailSchema.safeParse(input?.email);
  if (!email.success) return failure("invalid_email");

  const code = codeSchema.safeParse(input.code);
  if (!code.success) return failure("code_invalid");

  const checked = await checkEmailCode({ email: email.data, code: code.data });
  if (checked !== "ok") return failure(checked);

  goTo(safeNext(input.next));
}

export async function signInWithGoogle(form: FormData): Promise<never> {
  const next = safeNext(form.get("next"));
  const started = await startGoogleSignIn({
    redirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
  });
  if (!started) {
    goTo(next === HOME ? "/sign-in?error=google_failed" : `${withNext("/sign-in", next)}&error=google_failed`);
  }

  // Google's address, not a path of this app, so not goTo.
  redirect(started.url as Route);
}
