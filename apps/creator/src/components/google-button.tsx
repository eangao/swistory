"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@swistory/ui/components/button";
import { signInWithGoogle } from "@/server/sign-in-actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant="outline" size="lg" className="w-full" disabled={pending}>
      Continue with Google
    </Button>
  );
}

export function GoogleButton({ next, inAppBrowser }: { next: string; inAppBrowser: boolean }) {
  const [showAnyway, setShowAnyway] = useState(false);
  const [copied, setCopied] = useState<string>();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("Link copied.");
    } catch {
      setCopied("We could not copy the link. Copy it from the address bar.");
    }
  }

  if (inAppBrowser && !showAnyway) {
    return (
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="font-bold">Open this page in Chrome or Safari to use Google.</p>
        <Button variant="outline" size="lg" className="w-full" onClick={copyLink}>
          Copy link
        </Button>
        {/* Always there, so a screen reader hears what is put into it. */}
        <p role="status" className="text-sm text-swi-ink-muted">
          {copied}
        </p>
        <Button variant="ghost" onClick={() => setShowAnyway(true)}>
          Show Google anyway
        </Button>
      </div>
    );
  }

  return (
    <form action={signInWithGoogle}>
      <input type="hidden" name="next" value={next} />
      <Submit />
    </form>
  );
}
