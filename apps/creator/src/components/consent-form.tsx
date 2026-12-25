"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { ConsentDocument } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Checkbox } from "@swistory/ui/components/checkbox";
import { acceptConsent } from "@/server/consent-actions";

const BOXES = {
  terms: { lead: "I am 18 or older and I agree to the ", name: "Terms", href: "/terms" },
  privacy: { lead: "I agree to the ", name: "Privacy Notice", href: "/privacy" },
} as const;

export function ConsentForm({ documents, next }: { documents: ConsentDocument[]; next: string }) {
  const [state, action, pending] = useActionState(acceptConsent, null);
  const [ticked, setTicked] = useState<ConsentDocument[]>([]);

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
            <Checkbox
              name={document}
              checked={ticked.includes(document)}
              onCheckedChange={(checked) =>
                setTicked((now) => (checked ? [...now, document] : now.filter((other) => other !== document)))
              }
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
      <Button type="submit" size="lg" disabled={pending || ticked.length < documents.length}>
        Continue
      </Button>
    </form>
  );
}
