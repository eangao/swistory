"use client";

import { useState } from "react";
import { CHURCH_MAX } from "@swistory/shared/db/account-settings";
import { Button } from "@swistory/ui/components/button";
import { Field } from "@swistory/ui/components/field";
import { Input } from "@swistory/ui/components/input";
import { NAMED_CHURCHES } from "@/lib/church-choices";
import { saveSetting, type SettingAnswer } from "@/server/settings-actions";
import { useKeepsFocus } from "./book/use-keeps-focus";
import { ChoiceCards, SettingsSection } from "./settings-form";
import { useAsk } from "./use-ask";

const TITLE = "Our church or tradition";
const SHARED = "shared";
const ANOTHER = "another";
const CHOICES = [
  { id: SHARED, name: "Shared by all churches" },
  ...NAMED_CHURCHES.map((name) => ({ id: name, name })),
  { id: ANOTHER, name: "Another church" },
];

/** The last thing pressed, and how it went. An empty box is never sent. */
type Last =
  | { church: string | null; outcome: "saving" | "saved" | "failed" }
  | { church: string; outcome: "refused"; reason: string }
  | { outcome: "empty" };

function cardOf(church: string | null): string {
  if (church === null) return SHARED;
  return NAMED_CHURCHES.find((name) => name === church) ?? ANOTHER;
}

function ChurchBox({
  words,
  error,
  checking,
  takesFocus,
  onType,
  onSave,
}: {
  words: string;
  error: string | null;
  checking: boolean;
  /** When it comes because the grown-up asked for it. */
  takesFocus: boolean;
  onType: (words: string) => void;
  onSave: () => void;
}) {
  const keepsFocus = useKeepsFocus(checking);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!checking) onSave();
      }}
      className="flex max-w-105 min-w-0 flex-col items-start gap-3"
    >
      <Field label="The name of your church" error={error} className="w-full min-w-0 wrap-anywhere">
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            value={words}
            maxLength={CHURCH_MAX}
            autoFocus={takesFocus}
            readOnly={checking}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onType(event.target.value)}
            className="read-only:bg-swi-track"
          />
        )}
      </Field>
      <Button type="submit" disabled={checking} {...keepsFocus} className="data-disabled:opacity-50">
        {checking ? "Checking…" : "Save"}
      </Button>
      {/* Always there, so a screen reader hears what is put into it. Enter leaves focus in the box, not on the button. */}
      <p role="status" className="sr-only">
        {checking ? "Checking…" : null}
      </p>
    </form>
  );
}

/** The church the stories follow. A named one saves as it is pressed; a typed one is checked first, so it has a button. */
export function ChurchSetting({ church }: { church: string | null }) {
  const [saved, setSaved] = useState(church);
  const [words, setWords] = useState("");
  /** "Another church" or its Save was pressed, or words were typed, and no other card since. The box stays open whatever becomes of the words. */
  const [isOpen, setIsOpen] = useState(false);
  const [last, setLast] = useState<Last | null>(null);
  const ask = useAsk();

  // A card shows as pressed at once, and what was last saved shows again when it fails.
  const chosen = isOpen ? ANOTHER : cardOf(last?.outcome === "saving" ? last.church : saved);

  const savedWords = cardOf(saved) === ANOTHER ? saved : null;
  // A box that is there only because its church is the saved one shows that church, never words that were not saved.
  const shownWords = isOpen ? words : (savedWords ?? words);

  async function save(value: string | null) {
    const change: Last = { church: value, outcome: "saving" };
    setLast(change);
    const answer = await ask<SettingAnswer>(() => saveSetting({ field: "church", value }), { status: "error" });
    if (!answer) return;

    if (answer.status === "saved") setSaved(value);
    let next: Last = { church: value, outcome: answer.status === "saved" ? "saved" : "failed" };
    if (answer.status === "refused" && value !== null) next = { church: value, outcome: "refused", reason: answer.reason };
    // Only while it is still the last press: a newer one has its own answer coming.
    setLast((now) => (now === change ? next : now));
  }

  function choose(id: string) {
    setIsOpen(id === ANOTHER);
    if (savedWords !== null) setWords(savedWords);
    if (id === ANOTHER) setLast(null);
    else void save(id === SHARED ? null : id);
  }

  let error: string | null = null;
  if (last?.outcome === "empty") error = "Type the name of your church.";
  else if (last?.outcome === "refused") error = last.reason;

  return (
    <SettingsSection
      title={TITLE}
      description="Stories follow what your church teaches. Bible stories are always told as the Bible tells them."
      saved={last?.outcome === "saved"}
      onRetry={last?.outcome === "failed" ? () => void save(last.church) : undefined}
    >
      <ChoiceCards label={TITLE} choices={CHOICES} chosen={chosen} onChoose={choose} />
      {chosen === ANOTHER && (
        <ChurchBox
          words={shownWords}
          error={error}
          checking={last?.outcome === "saving"}
          takesFocus={isOpen}
          onType={(typed) => {
            setWords(typed);
            setIsOpen(true);
            // What was said was about the words before.
            setLast(null);
          }}
          onSave={() => {
            // Also when the words are the name of a card: the box would go, and focus with it.
            setWords(shownWords);
            setIsOpen(true);
            const name = shownWords.trim();
            if (!name) setLast({ outcome: "empty" });
            else void save(name);
          }}
        />
      )}
    </SettingsSection>
  );
}
