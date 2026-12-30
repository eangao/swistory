import type { MouseEventHandler } from "react";
import type { JesusDepiction } from "@swistory/shared/db/values";

const WORDS: Record<JesusDepiction, string> = {
  face: "Jesus is shown with a kind face.",
  "no-face": "Jesus is shown without his face.",
  "not-drawn": "Jesus is not drawn.",
};

/** How the family has Jesus shown, and the way to change it. */
export function JesusLine({
  jesus,
  onLeave,
}: {
  jesus: JesusDepiction;
  onLeave?: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <p>
      {WORDS[jesus]}{" "}
      {/* A full load: an idea with no plan yet is kept through one, and dropped by a move inside the app. */}
      <a
        href="/settings"
        onClick={onLeave}
        className="inline-flex min-h-swi-touch items-center rounded-swi-chip font-bold text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        Change this in Settings.
      </a>
    </p>
  );
}
