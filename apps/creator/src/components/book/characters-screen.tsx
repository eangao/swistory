"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { MAX_CHARACTERS, type BookView } from "@swistory/story-engine/contract";
import { Alert } from "@swistory/ui/components/alert";
import { buttonVariants } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { Input } from "@swistory/ui/components/input";
import { cn } from "@swistory/ui/lib/utils";
import { TextBox } from "@/components/create/text-box";
import { hasOpenJob, type BookShown } from "@/lib/book-shown";
import { changeCharacters } from "@/server/book-actions";
import type { CharacterChange } from "@/server/book-work";
import { CostButton } from "./cost-button";
import { BOOK_BUSY, UnreachableLine } from "./messages";
import { useBook, type BookHold } from "./use-book";
import { useFocusAfter } from "./use-focus-after";
import { isSame, stays } from "./use-kept-changes";
import { useLeaveWarning } from "./use-leave-warning";
import { usePress } from "./use-press";

type Character = BookView["characters"][number];
type Field = "name" | "description";
/** What is typed, by character. A box nothing was typed in is not here, and shows what is saved. */
type Typed = Record<string, Partial<Record<Field, string>>>;

/** What of the typed text stays now that the book was read again. */
const settle = (typed: Typed, now: Character[], was: Character[]): Typed =>
  Object.fromEntries(
    now.map((character) => {
      const before = was.find(({ id }) => id === character.id);
      const kept = Object.entries(typed[character.id] ?? {}).filter(([field, text]) =>
        stays(text, character[field as Field], before?.[field as Field], isSame),
      );
      return [character.id, Object.fromEntries(kept)];
    }),
  );

function useTypedCharacters(saved: Character[]) {
  const [typed, setTyped] = useState<Typed>({});
  const [was, setWas] = useState(saved);

  // Set while drawing, so that no old names are ever seen in between.
  if (was !== saved) {
    setWas(saved);
    setTyped(settle(typed, saved, was));
  }

  const shown = saved.map((character) => ({ ...character, ...typed[character.id] }));
  return {
    shown,
    /** Only what differs from what is saved, spaces at the ends aside: the rest may be old by now. */
    changes: shown.flatMap(({ id, name, description }, index): CharacterChange[] => {
      const now = saved[index]!;
      const change = {
        ...(!isSame(name, now.name) && { name: name.trim() }),
        ...(!isSame(description, now.description) && { description: description.trim() }),
      };
      return Object.keys(change).length > 0 ? [{ characterId: id, ...change }] : [];
    }),
    type: (id: string, field: Field, text: string) =>
      setTyped((all) => ({ ...all, [id]: { ...all[id], [field]: text } })),
  };
}

function CharacterCard({
  character,
  savedName,
  readOnly,
  onType,
  onPictureError,
}: {
  /** As typed. */
  character: Character;
  /** The picture is of the one that is saved. */
  savedName: string;
  readOnly: boolean;
  onType: (field: Field, text: string) => void;
  onPictureError: BookHold["onPictureError"];
}) {
  const id = useId();
  const { name, description, reference } = character;
  const noName = name.trim() ? null : "Write a name";
  const noLook = description.trim() ? null : "Say how this character looks";

  return (
    <Card as="li" className="flex min-w-0 flex-wrap items-start gap-5 p-4 sm:p-6">
      {reference ? (
        // Unoptimized: the address is short lived, or already the file.
        <Image
          key={reference.key}
          src={reference.url}
          alt={`Reference picture of ${savedName}`}
          width={reference.width ?? 512}
          height={reference.height ?? 512}
          unoptimized
          onError={() => onPictureError(reference.key)}
          className="size-44 rounded-swi-field object-cover"
        />
      ) : (
        <span aria-hidden="true" className="size-44 rounded-swi-field bg-swi-track" />
      )}
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-2">
        <label htmlFor={`${id}-name`} className="font-bold">
          Name
        </label>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={MAX_CHARACTERS.characterName}
          readOnly={readOnly}
          aria-invalid={noName ? true : undefined}
          aria-describedby={`${id}-no-name`}
          onChange={(event) => onType("name", event.target.value)}
          className="bg-swi-surface-soft read-only:bg-swi-track"
        />
        {/* Always there, so a screen reader hears what is put into it. */}
        <p id={`${id}-no-name`} role="status" className={noName ? "text-sm font-bold text-swi-danger" : "sr-only"}>
          {noName}
        </p>
        <label htmlFor={`${id}-look`} className="font-bold">
          How this character looks
        </label>
        <TextBox
          id={`${id}-look`}
          rows={6}
          max={MAX_CHARACTERS.characterDescription}
          value={description}
          readOnly={readOnly}
          aria-invalid={noLook ? true : undefined}
          aria-describedby={`${id}-no-look`}
          onChange={(event) => onType("description", event.target.value)}
          className="bg-swi-surface-soft read-only:bg-swi-track"
        />
        <p id={`${id}-no-look`} role="status" className={noLook ? "text-sm font-bold text-swi-danger" : "sr-only"}>
          {noLook}
        </p>
      </div>
    </Card>
  );
}

/** Why nothing was started. It takes focus from the button, and gives it on when it goes by itself. */
function Trouble({
  words,
  button,
  focusAfter,
}: {
  words: string;
  button: RefObject<HTMLElement | null>;
  focusAfter: RefObject<HTMLElement | null>;
}) {
  const reason = useRef<HTMLDivElement>(null);
  const part = useFocusAfter(focusAfter);

  // A late answer never takes focus from where the grown-up now works.
  useEffect(() => {
    const at = document.activeElement;
    if (at === document.body || button.current?.contains(at)) reason.current?.focus();
  }, [button, words]);

  return (
    <div ref={part}>
      <Alert
        ref={reason}
        tabIndex={-1}
        className="wrap-anywhere outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        {words}
      </Alert>
    </div>
  );
}

/** How each character looks, and one button that draws the book again (section 9 of the design). */
export function CharactersScreen({ initial }: { initial: BookShown }) {
  const hold = useBook(initial);
  const { shown, onPictureError } = hold;
  const { id: bookId, state, characters } = shown.book;
  const typed = useTypedCharacters(characters);
  const { working, trouble, press } = usePress(hold, BOOK_BUSY);
  // Started: the page is on its way to the book, and nothing typed is left behind.
  const [isLeaving, setIsLeaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const button = useRef<HTMLDivElement>(null);
  useLeaveWarning(typed.changes.length > 0 && !isLeaving);

  const isHeld = hasOpenJob(shown) || (state !== "in_review" && state !== "approved");
  const isBlank = typed.shown.some(({ name, description }) => !name.trim() || !description.trim());

  return (
    <>
      <UnreachableLine unreachable={hold.unreachable} />
      <Link
        href={`/books/${bookId}`}
        className="inline-flex min-h-swi-touch items-center self-start rounded-swi-chip font-bold text-swi-primary underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
      >
        Back to pages
      </Link>
      <div className="flex flex-col gap-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="rounded-swi-chip font-display text-3xl leading-tight font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid sm:text-4xl"
        >
          Characters
        </h1>
        <p className="text-lg text-swi-ink-muted">
          Each character keeps the same look on every page. Change the description to change how they are drawn.
        </p>
      </div>
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className={isHeld ? "font-bold text-swi-ink-muted" : "sr-only"}>
        {isHeld ? BOOK_BUSY : null}
      </p>
      <ul className="flex min-w-0 flex-col gap-4">
        {typed.shown.map((character, index) => (
          <CharacterCard
            key={character.id}
            character={character}
            savedName={characters[index]!.name}
            readOnly={isHeld || working}
            onType={(field, text) => typed.type(character.id, field, text)}
            onPictureError={onPictureError}
          />
        ))}
      </ul>
      <p
        role="note"
        className="rounded-swi-field border-(length:--swi-border-width) border-swi-accent-border bg-swi-accent-tint px-4 py-3"
      >
        Saving a change redraws every picture in this book. Pages you already approved will need checking again.
      </p>
      {trouble && <Trouble words={trouble} button={button} focusAfter={heading} />}
      <div className="flex flex-wrap items-start gap-3">
        <div ref={button} className="max-w-full min-w-0">
          <CostButton
            label="Save and redraw pictures"
            free={false}
            cost={shown.costs["cost:characters"]}
            disabled={isHeld || isBlank || typed.changes.length === 0}
            working={working}
            onPress={async (shownCost) => {
              const answer = await press(() => changeCharacters({ bookId, changes: typed.changes, shownCost }));
              if (answer === null) setIsLeaving(true);
            }}
          />
        </div>
        <Link href={`/books/${bookId}`} className={cn(buttonVariants({ variant: "outline" }))}>
          Cancel
        </Link>
      </div>
    </>
  );
}
