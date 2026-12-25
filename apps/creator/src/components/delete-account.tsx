"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Field } from "@swistory/ui/components/field";
import { Input } from "@swistory/ui/components/input";
import { deleteAccount, signInAgain, type DeleteResult } from "@/server/delete-account-actions";

const MESSAGES: Record<DeleteResult["code"], string> = {
  email_mismatch: "That does not match your email.",
  sign_in_again: "For your safety, sign in again and then delete.",
  not_switched_on: "Deleting is not switched on here.",
  still_making: "Something is still being made. Wait for it to finish, then delete.",
  failed: "We could not delete everything. Try again.",
};

function ConfirmPanel({ onClose }: { onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [email, setEmail] = useState("");
  const [failed, setFailed] = useState<DeleteResult["code"] | null>(null);
  const [deleting, startDeleting] = useTransition();
  const [leaving, startLeaving] = useTransition();
  const [cannotLeave, setCannotLeave] = useState(false);

  // The button that opened this is gone, and what will be lost should be read first.
  useEffect(() => heading.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (deleting) return;
    setFailed(null);
    setCannotLeave(false);
    startDeleting(async () => {
      try {
        setFailed((await deleteAccount({ email })).code);
      } catch (error) {
        // Success redirects, which arrives as an error, and is Next's. Anything else is an answer
        // that never came; pressing again is safe.
        unstable_rethrow(error);
        setFailed("failed");
      }
    });
  }

  function leave() {
    setCannotLeave(false);
    startLeaving(async () => {
      try {
        await signInAgain();
      } catch (error) {
        unstable_rethrow(error);
        setCannotLeave(true);
      }
    });
  }

  return (
    // The field has no name, so nothing typed can end up in an address.
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-swi-field border-(length:--swi-border-width) border-swi-danger p-4 sm:p-5"
    >
      <h3
        ref={heading}
        tabIndex={-1}
        className="rounded-swi-chip font-display text-xl leading-tight font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        Delete your account and books?
      </h3>
      <div className="flex flex-col gap-2">
        <p>
          <strong>What goes:</strong> your account, every book, and its pictures and sound. You cannot get them back.
        </p>
        <p>
          <strong>What stays:</strong> a record of payments, with your name removed.
        </p>
      </div>
      <Field
        label="Type your email to confirm"
        error={failed === "email_mismatch" ? MESSAGES.email_mismatch : null}
        className="max-w-105"
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid}
          />
        )}
      </Field>
      {failed && failed !== "email_mismatch" && <Alert>{MESSAGES[failed]}</Alert>}
      {failed === "sign_in_again" && (
        <Button
          className="self-start data-disabled:opacity-50"
          disabled={leaving}
          focusableWhenDisabled
          onClick={leave}
        >
          Sign in again
        </Button>
      )}
      {cannotLeave && <Alert>We could not sign you out. Try again.</Alert>}
      <div className="flex flex-wrap gap-2.5">
        {/* It keeps focus while it works, so the next thing said is heard from here. */}
        <Button
          type="submit"
          disabled={deleting}
          focusableWhenDisabled
          className="bg-swi-danger hover:bg-swi-danger/90 data-disabled:opacity-50"
        >
          Delete everything
        </Button>
        <Button variant="outline" disabled={deleting} onClick={onClose}>
          Keep my account
        </Button>
      </div>
      {/* Always there, so a screen reader hears what is put into it. Empty, it takes no room. */}
      <p role="status" className="font-bold empty:sr-only">
        {deleting ? "Deleting everything. Keep this page open." : null}
      </p>
    </form>
  );
}

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  // The button takes focus when somebody comes back to it, not when the page opens.
  const [cameBack, setCameBack] = useState(false);

  if (open) {
    return (
      <ConfirmPanel
        onClose={() => {
          setCameBack(true);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <Button
      variant="outline"
      autoFocus={cameBack}
      onClick={() => setOpen(true)}
      className="self-start border-swi-border-strong text-swi-ink"
    >
      Delete my account and books
    </Button>
  );
}
