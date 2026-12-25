"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Field } from "@swistory/ui/components/field";
import { Input } from "@swistory/ui/components/input";
import { SIGN_IN_ERRORS } from "@/lib/sign-in-messages";
import { requestEmailCode, verifyEmailCode } from "@/server/sign-in-actions";
import { Captcha } from "./captcha";
import { GoogleButton } from "./google-button";

const RESEND_AFTER = 60_000;

/** Whole seconds until another code may be sent, read from the clock: a hidden tab's timers lag. */
function useSecondsLeft(sentAt: number): number {
  const [now, setNow] = useState(sentAt);
  const left = Math.max(0, Math.ceil((sentAt + RESEND_AFTER - Math.max(now, sentAt)) / 1000));

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= sentAt + RESEND_AFTER) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [sentAt]);

  return left;
}

function ResendButton({ sentAt, disabled, onClick }: { sentAt: number; disabled: boolean; onClick: () => void }) {
  const left = useSecondsLeft(sentAt);

  return (
    // It holds itself on the press, so it stays focusable, or the keyboard would lose its place.
    <Button
      variant="outline"
      className="data-disabled:opacity-50"
      disabled={disabled || left > 0}
      focusableWhenDisabled
      onClick={onClick}
    >
      {left > 0 ? `Resend code (${left}s)` : "Resend code"}
    </Button>
  );
}

// `unchecked`: no answer came, so nothing is known about the code.
const MESSAGES = { ...SIGN_IN_ERRORS, unchecked: "We could not check the code. Try again." };

// `at` is the control the message stands beside.
type Failure = { code: keyof typeof MESSAGES; at: "send" | "verify" };

export function SignInForm({
  next,
  siteKey,
  inAppBrowser,
}: {
  next: string;
  siteKey: string | null;
  inAppBrowser: boolean;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  // Set once a code is on its way, which is what moves the screen to the code step.
  const [sent, setSent] = useState<{ email: string; at: number } | null>(null);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [token, setToken] = useState("");
  const [captchaBroken, setCaptchaBroken] = useState(false);
  // What the screen reader is told after "Resend code", which otherwise changes nothing it reads.
  const [resent, setResent] = useState(false);
  // The email field takes focus when somebody comes back to it, not when the page opens.
  const [cameBack, setCameBack] = useState(false);
  const [sends, setSends] = useState(0);
  const [sending, startSending] = useTransition();
  const [verifying, startVerifying] = useTransition();

  const checking = siteKey !== null && token === "";
  const cannotSend = sending || checking;

  function send(address: string) {
    if (cannotSend) return;
    setFailed(null);
    // Emptied first, or the same words a second time would say nothing.
    setResent(false);
    const again = sent !== null;
    const at = Date.now();
    startSending(async () => {
      let result: Awaited<ReturnType<typeof requestEmailCode>>;
      try {
        result = await requestEmailCode({ email: address, captchaToken: token || undefined });
      } catch (error) {
        // A redirect arrives as an error, and is Next's. Anything else is an answer that never came.
        unstable_rethrow(error);
        result = { status: "error", code: "send_failed" };
      }
      // A token works once.
      setSends((count) => count + 1);
      setToken("");
      if (result.status === "error") return setFailed({ code: result.code, at: "send" });
      setCode("");
      setSent({ email: result.email, at });
      setResent(again);
    });
  }

  function submitEmail(event: FormEvent) {
    event.preventDefault();
    send(email);
  }

  function submitCode(event: FormEvent) {
    event.preventDefault();
    if (!sent || verifying) return;
    setFailed(null);
    startVerifying(async () => {
      try {
        const result = await verifyEmailCode({ email: sent.email, code, next });
        setFailed({ code: result.code, at: "verify" });
      } catch (error) {
        // Success redirects, which arrives as an error, and is Next's.
        unstable_rethrow(error);
        setFailed({ code: "unchecked", at: "verify" });
      }
    });
  }

  function startOver() {
    setSent(null);
    setFailed(null);
    setResent(false);
    setCameBack(true);
  }

  const sentTo = sent && `We sent a 6 digit code to ${sent.email}. It works for 10 minutes.`;
  const message = failed && MESSAGES[failed.code];
  const emailError = failed?.code === "invalid_email" ? message : null;
  const codeError = failed?.code === "code_invalid" ? message : null;
  const otherError = (at: Failure["at"]) =>
    failed?.at === at && !emailError && !codeError ? <Alert>{message}</Alert> : null;

  const captcha = (
    <>
      {siteKey !== null && (
        <>
          <Captcha
            siteKey={siteKey}
            resetKey={sends}
            onToken={setToken}
            onLoadError={() => setCaptchaBroken(true)}
          />
          {/* Always there, so a screen reader hears what is put into it. Empty, it takes no room. */}
          <p role="status" className="text-sm text-swi-ink-muted empty:sr-only">
            {checking && !captchaBroken ? "Checking your browser before we send a code…" : null}
          </p>
          {captchaBroken && <Alert>{SIGN_IN_ERRORS.captcha_failed}</Alert>}
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <GoogleButton next={next} inAppBrowser={inAppBrowser} />

      <div className="flex items-center gap-3 text-sm text-swi-ink-muted">
        <span className="h-px flex-1 bg-swi-border" />
        or
        <span className="h-px flex-1 bg-swi-border" />
      </div>

      {sent === null ? (
        // The fields have no name, so a submit before the script arrives puts nothing in the address.
        <form key="email" noValidate onSubmit={submitEmail} className="flex flex-col gap-4">
          <Field label="Email" error={emailError}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                autoFocus={cameBack}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid}
              />
            )}
          </Field>
          <Button type="submit" size="lg" disabled={cannotSend}>
            Email me a code
          </Button>
          {otherError("send")}
        </form>
      ) : (
        <form key="code" noValidate onSubmit={submitCode} className="flex flex-col gap-4">
          <Field label="Code" hint={<span className="wrap-anywhere">{sentTo}</span>} error={codeError}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                // No maxLength: it would cut a pasted " 123456" short before the space is dropped.
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-describedby={describedBy}
                aria-invalid={invalid}
              />
            )}
          </Field>
          <Button type="submit" size="lg" disabled={verifying}>
            Sign in
          </Button>
          {otherError("verify")}
          <ResendButton sentAt={sent.at} disabled={cannotSend} onClick={() => send(sent.email)} />
          {otherError("send")}
          <p role="status" className="sr-only">
            {resent ? sentTo : null}
          </p>
          {/* Held during a send, whose answer would bring this step back. */}
          <Button variant="ghost" disabled={sending} onClick={startOver}>
            Use a different email
          </Button>
        </form>
      )}

      {captcha}
    </div>
  );
}
