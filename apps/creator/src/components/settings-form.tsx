"use client";

import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import type { AccountSettings } from "@swistory/shared/db/account-settings";
import type { JesusDepiction, Translation } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { Field } from "@swistory/ui/components/field";
import { Select } from "@swistory/ui/components/select";
import { Switch } from "@swistory/ui/components/switch";
import { cn } from "@swistory/ui/lib/utils";
import { TRANSLATION_LABELS } from "@/lib/labels";
import type { Choice } from "@/lib/setting-choices";
import { saveSetting } from "@/server/settings-actions";

type SettingField = keyof AccountSettings;
/** The last change made to a field, and how it went. */
type Change = { value: AccountSettings[SettingField]; outcome: "saving" | "saved" | "failed" };
type Save = <F extends SettingField>(field: F, value: AccountSettings[F]) => void;

const READ_MODE = [
  { field: "movement", label: "Gentle movement in pictures" },
  { field: "tapSounds", label: "Sounds when tapping" },
  { field: "autoPageTurn", label: "Turn the page by itself after reading" },
] as const;

// The app's own language. Nothing is stored: only English can be chosen.
const LANGUAGES = [
  { id: "en", name: "English" },
  { id: "tl", name: "Tagalog", description: "Coming later", disabled: true },
  { id: "ceb", name: "Cebuano", description: "Coming later", disabled: true },
];

/** One card of Settings. With `onRetry` it says a change failed; `saved` says it did not. */
export function SettingsSection({
  title,
  description,
  saved = false,
  onRetry,
  children,
}: {
  title: string;
  description: ReactNode;
  saved?: boolean;
  onRetry?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <Card as="section" aria-labelledby={id} className="flex flex-col gap-3 max-sm:p-5">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2
            id={id}
            ref={heading}
            tabIndex={-1}
            className="rounded-swi-chip font-display text-2xl leading-tight font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
          >
            {title}
          </h2>
          {/* Always there, so a screen reader hears what is put into it. */}
          <p role="status" className="text-sm font-bold text-swi-success">
            {saved ? "Saved" : null}
          </p>
        </div>
        <p className="mt-1 wrap-anywhere text-swi-ink-muted">{description}</p>
      </div>
      {children}
      {onRetry && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>We could not save that.</Alert>
          <Button
            variant="outline"
            onClick={() => {
              // This button goes away, and focus would go with it.
              heading.current?.focus();
              onRetry();
            }}
          >
            Try again
          </Button>
        </div>
      )}
    </Card>
  );
}

/** A choice of one, as cards. The pressed card does nothing when it is pressed again. */
export function ChoiceCards<Id extends string>({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string;
  choices: readonly (Omit<Choice<Id>, "description"> & { description?: string; disabled?: boolean })[];
  chosen: Id;
  onChoose?: (id: Id) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2.5">
      {choices.map(({ id, name, description, disabled }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === chosen}
          disabled={disabled}
          onClick={() => id !== chosen && onChoose?.(id)}
          className={cn(
            "flex min-h-swi-touch flex-[1_1_10rem] cursor-pointer flex-col justify-center gap-0.5 rounded-swi-field border-(length:--swi-border-width) border-swi-border bg-swi-surface px-4 py-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:border-dashed disabled:bg-swi-ground",
            id === chosen && "border-swi-primary ring-1 ring-swi-primary",
          )}
        >
          <span className="text-lg leading-snug font-bold">{name}</span>{" "}
          {description && <span className="text-sm text-swi-ink-muted">{description}</span>}
        </button>
      ))}
    </div>
  );
}

/** Every section but the church and Account. Each control saves as it changes. */
export function SettingsForm({
  settings,
  voices,
  jesusChoices,
}: {
  settings: AccountSettings;
  voices: readonly Choice[];
  jesusChoices: readonly Choice<JesusDepiction>[];
}) {
  const [saved, setSaved] = useState(settings);
  const [changes, setChanges] = useState<Partial<Record<SettingField, Change>>>({});
  const [, startTransition] = useTransition();
  const noteId = useId();

  // A control shows a change at once, and goes back to what was last saved when it fails.
  const shown = { ...saved };
  for (const [field, { value, outcome }] of Object.entries(changes)) {
    if (outcome !== "failed") Object.assign(shown, { [field]: value });
  }

  const save: Save = (field, value) => {
    const change: Change = { value, outcome: "saving" };
    setChanges((now) => ({ ...now, [field]: change }));
    startTransition(async () => {
      let outcome: Change["outcome"] = "failed";
      try {
        const result = await saveSetting({ field, value });
        if (result.status === "saved") outcome = "saved";
      } catch (error) {
        // A redirect arrives as an error, and is Next's. Anything else is an answer that never came.
        unstable_rethrow(error);
      }
      if (outcome === "saved") setSaved((now) => ({ ...now, [field]: value }));
      // Only while it is still the field's last change: a newer press has its own answer coming.
      setChanges((now) => (now[field] === change ? { ...now, [field]: { value, outcome } } : now));
    });
  };

  const stateOf = (...fields: SettingField[]) => {
    const made = fields.flatMap((field) => (changes[field] ? [{ field, ...changes[field] }] : []));
    const failed = made.filter(({ outcome }) => outcome === "failed");
    return {
      saved: made.length > 0 && made.every(({ outcome }) => outcome === "saved"),
      onRetry: failed.length > 0 ? () => failed.forEach(({ field, value }) => save(field, value)) : undefined,
    };
  };

  return (
    <>
      <SettingsSection title="Language" description="The language of your stories and of the app.">
        <ChoiceCards label="Language" choices={LANGUAGES} chosen="en" />
      </SettingsSection>

      {voices.length > 0 && (
        <SettingsSection
          title="Read-aloud voice"
          description="The voice your child hears in Read to me and in videos."
          {...stateOf("voiceId")}
        >
          <ChoiceCards
            label="Read-aloud voice"
            choices={voices}
            chosen={shown.voiceId}
            onChoose={(id) => save("voiceId", id)}
          />
        </SettingsSection>
      )}

      <SettingsSection
        title="Bible verses"
        description="The translation used when a book shows a verse."
        {...stateOf("translation")}
      >
        <Field label="Translation" className="max-w-105">
          {({ id }) => (
            <>
              <Select
                id={id}
                aria-describedby={noteId}
                value={shown.translation}
                onChange={(event) => save("translation", event.target.value as Translation)}
              >
                {Object.entries(TRANSLATION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <p id={noteId} className="text-sm text-swi-ink-muted">
                Used for new books. A book keeps the translation it was made with. Other versions need their
                publisher&apos;s permission, so they are not offered here.
              </p>
            </>
          )}
        </Field>
      </SettingsSection>

      {jesusChoices.length > 0 && (
        <SettingsSection
          title="Pictures of Jesus"
          description="Families and churches differ on this. Choose what fits yours. A change works on new pictures."
          {...stateOf("jesusDepiction")}
        >
          <ChoiceCards
            label="Pictures of Jesus"
            choices={jesusChoices}
            chosen={shown.jesusDepiction ?? "face"}
            onChoose={(id) => save("jesusDepiction", id)}
          />
        </SettingsSection>
      )}

      <SettingsSection
        title="Read mode"
        description="How books behave when your child reads."
        {...stateOf(...READ_MODE.map(({ field }) => field))}
      >
        <div className="flex flex-col items-start gap-1">
          {READ_MODE.map(({ field, label }) => (
            <label key={field} className="flex cursor-pointer items-center gap-3 text-lg leading-snug font-bold">
              <Switch checked={shown[field]} onCheckedChange={(checked) => save(field, checked)} />
              {label}
            </label>
          ))}
        </div>
      </SettingsSection>
    </>
  );
}
