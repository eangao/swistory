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
import { costWords } from "@/lib/labels";
import type { BookCosts } from "@/server/book-costs";
import type { StylePictures } from "@/server/style-pictures";

type Choice<T> = { value: T; name: string; about: string; note?: string; suggested?: boolean };

const SUGGESTED = "rounded-swi-pill bg-swi-ink px-2 py-0.5 text-xs text-swi-surface";

function ChoiceList<T extends string | number>({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string;
  choices: readonly Choice<T>[];
  chosen: T;
  onChoose: (value: T) => void;
}) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-[1_1_16rem] flex-col gap-2.5">
      <h2 id={id} className="font-bold">
        {label}
      </h2>
      {choices.map(({ value, name, about, note, suggested }) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === chosen}
          onClick={() => onChoose(value)}
          className={cn(
            "flex min-h-12 min-w-0 cursor-pointer flex-col gap-0.5 rounded-swi-tile border-(length:--swi-border-width) border-swi-border bg-swi-surface px-3.5 py-2.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50",
            value === chosen && "border-swi-accent-border bg-swi-accent",
          )}
        >
          <span className="flex flex-wrap items-center gap-2 font-bold">
            {name}
            {suggested && (
              <>
                {" "}
                <span className={SUGGESTED}>Suggested</span>
              </>
            )}
          </span>{" "}
          <span className="text-sm">{about}</span>
          {note && (
            <>
              {" "}
              <span className="text-sm">{note}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

function StyleTile({
  name,
  picture,
  chosen,
  suggested,
  onChoose,
}: {
  name: string;
  /** The address of its sample. */
  picture: string | undefined;
  chosen: boolean;
  suggested: boolean;
  onChoose: () => void;
}) {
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
        <span className={cn("absolute top-1.5 left-1.5", SUGGESTED)}>Suggested</span>
      )}
    </button>
  );
}

const AGES = ageBand.options.map((value) => ({
  value,
  name: value.replace("-", " to "),
  about: AGE_BANDS[value].description,
}));
const LENGTH_NAMES: Record<PageCount, string> = { 6: "Short", 10: "Medium", 14: "Long" };
const LONGEST = Math.max(...PAGE_COUNTS);

/** A slow, warm pace for reading to a child. */
const WORDS_READ_A_MINUTE = 100;

/** Rough: the words the age's pages aim at, read aloud. */
function readingTime(age: AgeBand, pageCount: PageCount): string {
  const { min, max } = AGE_BANDS[age].targetWords;
  const minutes = Math.max(1, Math.round((((min + max) / 2) * pageCount) / WORDS_READ_A_MINUTE));
  return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"} to read`;
}

function lengthsFor(age: AgeBand, costs: BookCosts): Choice<PageCount>[] {
  return PAGE_COUNTS.map((value) => {
    const cost = costs[value];
    return {
      value,
      name: LENGTH_NAMES[value],
      about: [`${value} pages`, readingTime(age, value), ...(cost ? [costWords(cost)] : [])].join(" · "),
      note: value === LONGEST ? "There is more to check before a child can read it." : undefined,
      suggested: value === AGE_BANDS[age].suggestedPageCount,
    };
  });
}

/** The age, the length, and the picture style. */
export function BookChoices({
  ageBand: age,
  pageCount,
  styleId,
  suggested,
  hasPlan,
  costs,
  stylePictures,
  jesusLine,
  onAge,
  onLength,
  onStyle,
}: {
  ageBand: AgeBand;
  pageCount: PageCount;
  styleId: PictureStyle;
  suggested: readonly PictureStyle[];
  hasPlan: boolean;
  costs: BookCosts;
  stylePictures: StylePictures;
  /** Under the styles: how Jesus is shown, for a story that has it. */
  jesusLine: ReactNode;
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
        <ChoiceList label="Who is it for?" choices={AGES} chosen={age} onChoose={onAge} />
        <ChoiceList label="Length" choices={lengthsFor(age, costs)} chosen={pageCount} onChoose={onLength} />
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
              name={style.name}
              picture={stylePictures[style.id]}
              chosen={style.id === styleId}
              suggested={suggested.includes(style.id)}
              onChoose={() => onStyle(style.id)}
            />
          ))}
        </div>
        {jesusLine}
      </div>
    </>
  );
}
