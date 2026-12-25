import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { supabaseConfigured, turnstileSiteKey } from "@swistory/shared/env";
import { Alert } from "@swistory/ui/components/alert";
import { Card } from "@swistory/ui/components/card";
import { PlainBar } from "@/components/plain-bar";
import { SignInForm } from "@/components/sign-in-form";
import { isInAppBrowser } from "@/lib/in-app-browser";
import { SIGN_IN_ERRORS, SIGN_IN_NOTICES } from "@/lib/sign-in-messages";
import { safeNext } from "@/server/safe-next";

export const metadata: Metadata = { title: "Sign in" };

type Query = Record<"next" | "error" | "notice", string | string[] | undefined>;

/** The message for a known code. Anything else in the query says nothing. */
function messageFor(messages: Record<string, string>, code: string | string[] | undefined) {
  return typeof code === "string" && Object.hasOwn(messages, code) ? messages[code] : undefined;
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<Partial<Query>> }) {
  const query = await searchParams;
  const error = messageFor(SIGN_IN_ERRORS, query.error);
  const notice = messageFor(SIGN_IN_NOTICES, query.notice);
  const userAgent = (await headers()).get("user-agent");

  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      <main className="mx-auto flex w-full max-w-115 flex-col gap-4 px-5 py-8 sm:py-14">
        {notice && <Alert tone="notice">{notice}</Alert>}
        {error && <Alert>{error}</Alert>}
        <Card className="flex flex-col gap-4 sm:p-8">
          <h1 className="font-display text-3xl leading-tight font-bold">Sign in to save your books</h1>
          <p className="text-swi-ink-muted">For grown-ups. Children do not need an account to read.</p>
          {supabaseConfigured() ? (
            <>
              <SignInForm
                next={safeNext(query.next)}
                siteKey={turnstileSiteKey()}
                inAppBrowser={isInAppBrowser(userAgent)}
              />
              <p className="text-sm text-swi-ink-muted">
                New here? The same steps create your account. No password needed.
              </p>
            </>
          ) : (
            <p className="font-bold">Sign in is not set up on this computer.</p>
          )}
        </Card>
        <p className="text-sm text-swi-ink-muted">
          By continuing you will be asked to accept our{" "}
          <Link href="/terms" className="font-bold text-swi-primary underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-bold text-swi-primary underline">
            Privacy Notice
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
