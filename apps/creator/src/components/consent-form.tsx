"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import type { ConsentDocument } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Checkbox } from "@swistory/ui/components/checkbox";
import { acceptConsent, type ConsentFormState } from "@/server/consent-actions";

const BOXES = {
  terms: { lead: "I am 18 or older and I agree to the ", name: "Terms", href: "/terms" },
  privacy: { lead: "I agree to the ", name: "Privacy Notice", href: "/privacy" },
} as const;

async function submit(state: ConsentFormState, form: FormData): Promise<ConsentFormState> {
  try {
    return await acceptConsent(state, form);
  } catch (error) {
    // A redirect arrives as an error, and is Next's. Anything else is an answer that never came.
    unstable_rethrow(error);
    return { error: "We could not save your answer. Try again." };
  }
}

export function ConsentForm({
  documents,
  versions,
  next,
}: {
  documents: ConsentDocument[];
  versions: Record<ConsentDocument, string>;
  next: string;
}) {
  const [state, action, pending] = useActionState(submit, null);
  // A tick is for one version of a document, so a changed one is unticked and read again.
  const [ticked, setTicked] = useState<string[]>([]);
  const tickFor = (document: ConsentDocument) => `${document}@${versions[document]}`;

  return (
    <form
      // Not `action={...}`: React resets a form after its action, which empties the real inputs
      // while the boxes still look ticked.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="next" value={next} />
      {documents.map((document) => {
        const { lead, name, href } = BOXES[document];
        return (
          // A browser does not tick the box for a press on a link inside its label.
          <label key={document} className="flex cursor-pointer items-start gap-2">
            <input type="hidden" name={`${document}Version`} value={versions[document]} />
            <Checkbox
              name={document}
              checked={ticked.includes(tickFor(document))}
              onCheckedChange={(checked) => {
                const tick = tickFor(document);
                setTicked((now) => (checked ? [...now, tick] : now.filter((other) => other !== tick)));
              }}
            />
            <span className="py-2.5">
              {lead}
              <Link href={href} target="_blank" rel="noopener" className="font-bold text-swi-primary underline">
                {name}
              </Link>
            </span>
          </label>
        );
      })}
      {state && <Alert>{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending || !documents.every((document) => ticked.includes(tickFor(document)))}>
        Continue
      </Button>
    </form>
  );
}
