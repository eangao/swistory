import { finishGoogleSignIn } from "@swistory/shared/auth/google";
import { logAuthFailure } from "@swistory/shared/auth/log-failure";
import type { SignInErrorCode } from "@/lib/sign-in-messages";
import { goTo } from "@/server/go-to";
import { safeNext, withNext } from "@/server/safe-next";

/** Where Google sends the browser back to. Signed out by nature, so no gate. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const next = safeNext(query.get("next"));
  const fail = (code: SignInErrorCode) => goTo(`${withNext("/sign-in", next)}&error=${code}`);

  const error = query.get("error");
  if (error === "access_denied") fail("google_cancelled");

  const reason = query.get("error_code") ?? error;
  if (reason !== null) {
    // Anybody can write this query, and the description can quote a code: log a plain code only.
    logAuthFailure("Coming back from Google sign in", {
      code: /^\w{1,64}$/.test(reason) ? reason : "unknown",
      message: "the return address carried an error",
    });
    fail("google_failed");
  }

  const code = query.get("code");
  if (!code || !(await finishGoogleSignIn(code))) fail("google_failed");

  goTo(next);
}
