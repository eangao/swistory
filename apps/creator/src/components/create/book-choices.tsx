import { useId, type ReactNode } from "react";
import Image from "next/image";
import {
  ageBand,
  PAGE_COUNTS,
  PICTURE_STYLES,
  type AgeBand,
  type PageCount,
  type PictureStyle,
} from "@swistory/shared/db/values";
import { AGE_BANDS } from "@swistory/story-engine/contract";
import { cn } from "@swistory/ui/lib/utils";
import { stylePicture } from "@/lib/style-pictures";

function ChoiceRow<T extends string | number>({
  label,
  choices,
  chosen,
  onChoose,
  children,
}: {
  label: string;
  choices: readonly { value: T; name: string }[];
  chosen: T;
  onChoose: (value: T) => void;
  children?: ReactNode;
}) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-[1_1_16rem] flex-col gap-2.5">
      <h2 id={id} className="font-bold">
        {label}
      </h2>
      <div className="flex gap-2">
        {choices.map(({ value, name }) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === chosen}
            onClick={() => onChoose(value)}
            className={cn(
              "min-h-12 min-w-0 flex-1 cursor-pointer rounded-swi-tile border-(length:--swi-border-width) border-swi-border bg-swi-surface px-1 font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50",
              value === chosen && "border-swi-accent-border bg-swi-accent",
            )}
          >
            {name}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

function StyleTile({
  id,
  name,
  chosen,
  suggested,
  onChoose,
}: {
  id: PictureStyle;
  name: string;
  chosen: boolean;
  suggested: boolean;
  onChoose: () => void;
}) {
  const picture = stylePicture(id);

  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={cn(
        "relative flex min-h-swi-touch min-w-0 cursor-pointer flex-col gap-2 rounded-swi-field border-(length:--swi-border-width) border-swi-border bg-swi-surface p-2.5 text-center font-bold outline-none wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50",
        chosen && "border-swi-primary ring-1 ring-swi-primary",
      )}
    >
      {picture ? (
        // No alt: the style's name stands under it.
        <Image
          src={picture}
          alt=""
          width={320}
          height={180}
          unoptimized
          className="h-14 w-full rounded-swi-chip object-cover"
        />
      ) : (
        <span aria-hidden="true" className="h-14 w-full rounded-swi-chip bg-swi-track" />
      )}
      <span className="w-full">{name}</span>{" "}
      {suggested && (
        <span className="absolute top-1.5 left-1.5 rounded-swi-pill bg-swi-ink px-2 py-0.5 text-xs text-swi-surface">
          Suggested
        </span>
      )}
    </button>
  );
}

const AGES = ageBand.options.map((value) => ({ value, name: value.replace("-", " to ") }));
const LENGTHS = PAGE_COUNTS.map((value) => ({ value, name: `${value} pages` }));

/** The age, the length, and the picture style. */
export function BookChoices({
  ageBand: age,
  pageCount,
  styleId,
  suggested,
  hasPlan,
  onAge,
  onLength,
  onStyle,
}: {
  ageBand: AgeBand;
  pageCount: PageCount;
  styleId: PictureStyle;
  suggested: readonly PictureStyle[];
  hasPlan: boolean;
  onAge: (ageBand: AgeBand) => void;
  onLength: (pageCount: PageCount) => void;
  onStyle: (styleId: PictureStyle) => void;
}) {
  const id = useId();
  // A reopened draft has a plan and no suggestions: nothing keeps them.
  const hint = suggested.length ? "We suggest two for this story. Pick any you like." : "Pick any you like.";

  return (
    <>
      <div className="flex flex-wrap gap-6">
        <ChoiceRow label="Child's age" choices={AGES} chosen={age} onChoose={onAge}>
          <p className="text-sm text-swi-ink-muted">{AGE_BANDS[age].description}</p>
        </ChoiceRow>
        <ChoiceRow label="Length" choices={LENGTHS} chosen={pageCount} onChoose={onLength} />
      </div>
      <div role="group" aria-labelledby={id} className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={id} className="font-bold">
            Picture style
          </h2>
          <p className="text-sm text-swi-ink-muted">
            {hasPlan ? hint : "We will suggest two once your story plan is ready"}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PICTURE_STYLES.map((style) => (
            <StyleTile
              key={style.id}
              {...style}
              chosen={style.id === styleId}
              suggested={suggested.includes(style.id)}
              onChoose={() => onStyle(style.id)}
            />
          ))}
        </div>
      </div>
    </>
  );
}
