"use client";

import { useId, useRef, type ReactNode, type RefObject } from "react";
import { Check } from "lucide-react";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Spinner } from "@/components/create/spinner";
import { START_WORDS } from "@/lib/review-rules";
import type { ApproveAnswer } from "@/server/approvals";
import type { BookHold } from "./use-book";
import { useFocusAfter } from "./use-focus-after";
import { useKeepsFocus } from "./use-keeps-focus";
import { useSend } from "./use-send";

/** Why an approval was not saved. Null when it was. `changed` is also said of a part that is not ready any more. */
export function approveTrouble(answer: ApproveAnswer | null, changed: string): string | null {
  if (!answer || answer.status === "approved") return null;
  return answer.status === "error" ? START_WORDS.error : changed;
}

/** The approval of one page, or of the cover: its button, or that it is approved. */
export function ApprovePart({
  refresh,
  isApproved,
  canApprove,
  hint,
  label,
  changed,
  approve,
  children,
}: {
  refresh: BookHold["refresh"];
  isApproved: boolean;
  canApprove: boolean;
  /** Why it cannot be approved now. */
  hint: string | null;
  /** "Approve this page" */
  label: string;
  /** "This page changed. Please look again." */
  changed: string;
  /** Sends what is on the screen. */
  approve: () => Promise<ApproveAnswer>;
  /** Offered once it is approved. */
  children?: ReactNode;
}) {
  const { working, answer, send } = useSend<ApproveAnswer>(refresh);
  const said = useRef<HTMLParagraphElement>(null);
  const trouble = approveTrouble(answer, changed);

  return (
    <div className="flex flex-col items-start gap-3">
      {trouble && !isApproved && <Alert>{trouble}</Alert>}
      {!isApproved && (
        <ApproveButton
          label={label}
          hint={hint}
          working={working}
          canApprove={canApprove}
          focusAfter={said}
          onPress={() => void send(approve, { status: "error" })}
        />
      )}
      {/* Always there, so a screen reader hears what is put into it, and focus has a place to go. */}
      <p
        ref={said}
        role="status"
        tabIndex={-1}
        className={
          isApproved
            ? "inline-flex min-h-swi-touch items-center gap-2 rounded-swi-chip font-bold text-swi-success outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
            : "sr-only"
        }
      >
        {isApproved && (
          <>
            <Check aria-hidden="true" className="size-5 shrink-0" />
            Approved
          </>
        )}
      </p>
      {isApproved && children}
    </div>
  );
}

function ApproveButton({
  label,
  hint,
  working,
  canApprove,
  focusAfter,
  onPress,
}: {
  label: string;
  hint: string | null;
  working: boolean;
  canApprove: boolean;
  focusAfter: RefObject<HTMLElement | null>;
  onPress: () => void;
}) {
  const hintId = useId();
  const part = useFocusAfter(focusAfter);
  const keepsFocus = useKeepsFocus(working);

  return (
    <div ref={part} className="flex max-w-full flex-col items-start gap-1.5">
      {/* It keeps focus while it works, and if it goes off by itself, so what is said next is heard from here. */}
      <Button
        disabled={working || !canApprove}
        {...keepsFocus}
        aria-describedby={hint ? hintId : undefined}
        onClick={onPress}
        className="bg-swi-success hover:bg-swi-success/90 data-disabled:opacity-50"
      >
        {working && <Spinner />}
        {label}
      </Button>
      {hint && (
        <p id={hintId} className="text-sm text-swi-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
