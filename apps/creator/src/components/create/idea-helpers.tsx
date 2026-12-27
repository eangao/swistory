"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AgeBand, StoryKind } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { cn } from "@swistory/ui/lib/utils";
import { useAsk } from "@/components/use-ask";
import { CHIP_GROUPS, GROUPS_FOR, type ChipGroup, type Chips } from "@/lib/idea-choices";
import { suggestIdeas, writeIdeaFromChips, type IdeaAnswer, type IdeasAnswer } from "@/server/create-actions";
import { Spinner } from "./spinner";
import { WENT_WRONG } from "./trouble";

type Helper = "chips" | "ideas";
/** An idea that waits for a yes, and what was pressed for it. */
type Offer = { from: Helper; idea: string; opener: HTMLElement };
type Help = {
  working: Helper | null;
  failed: Helper | null;
  offer: Offer | null;
  ideas: readonly string[] | null;
  /** For a screen reader only. */
  said: string | null;
};

const NOTHING: Help = { working: null, failed: null, offer: null, ideas: null, said: null };
const WORKING: Record<Helper, string> = { chips: "Writing your idea...", ideas: "Finding three ideas..." };

function ChipRow({
  group,
  chosen,
  onTap,
}: {
  group: ChipGroup;
  chosen: string | undefined;
  onTap: (choice: string) => void;
}) {
  const id = useId();
  const { label, choices } = CHIP_GROUPS[group];

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="font-bold">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={choice === chosen}
            onClick={() => onTap(choice)}
            className={cn(
              "min-h-swi-touch cursor-pointer rounded-swi-pill border-(length:--swi-border-width) border-swi-border bg-swi-surface px-4 font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50",
              choice === chosen && "border-swi-accent-border bg-swi-accent",
            )}
          >
            {choice}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "Replace your idea?", with the idea that would take its place. */
function ReplaceQuestion({
  offer,
  onReplace,
  onKeep,
}: {
  offer: Offer;
  onReplace: (offer: Offer) => void;
  onKeep: (offer: Offer) => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-swi-field border-(length:--swi-border-width) border-swi-accent-border bg-swi-accent-tint p-4">
      <div className="flex flex-col gap-1 wrap-anywhere">
        <p className="font-bold">Replace your idea?</p>
        <p>{offer.idea}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onReplace(offer)}>
          Replace it
        </Button>
        <Button size="sm" variant="outline" onClick={() => onKeep(offer)}>
          Keep mine
        </Button>
      </div>
    </div>
  );
}

/** The two ways to an idea without typing one: from a few chips, or one of three (the design, section 9). */
export function IdeaHelpers({
  kind,
  ageBand,
  idea,
  onFill,
}: {
  kind: StoryKind;
  ageBand: AgeBand;
  idea: string;
  /** `goThere` is false when the grown-up is busy somewhere else on the page. */
  onFill: (idea: string, goThere: boolean) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chips, setChips] = useState<Chips>({});
  const [help, setHelp] = useState(NOTHING);
  const [helpedKind, setHelpedKind] = useState(kind);
  const ask = useAsk();
  const lastRequest = useRef(0);
  /** An answer meets the words in the box when it lands, not those from when it was asked for. */
  const box = useRef(idea);

  // What was found or asked for was for the other kind of story.
  if (kind !== helpedKind) {
    setHelpedKind(kind);
    setHelp(NOTHING);
    setChips(Object.fromEntries(Object.entries(chips).filter(([group]) => GROUPS_FOR[kind].includes(group as ChipGroup))));
  }

  useEffect(() => {
    box.current = idea;
  }, [idea]);

  // An answer still on its way is dropped when the kind changes or the page is left.
  useEffect(
    () => () => {
      lastRequest.current++;
    },
    [kind],
  );

  /** Null when the answer is of no use any more. */
  async function work<T extends IdeaAnswer | IdeasAnswer>(helper: Helper, call: () => Promise<T>) {
    const request = ++lastRequest.current;
    setHelp((now) => ({ ...now, working: helper, failed: null, offer: null, said: WORKING[helper] }));
    const answer = await ask<T | { status: "error" }>(call, { status: "error" });
    if (!answer || request !== lastRequest.current) return null;
    const failed = answer.status === "error" ? helper : null;
    setHelp((now) => ({ ...now, working: null, failed, said: null }));
    // The panel may have been closed meanwhile.
    if (failed) setOpen(true);
    return answer;
  }

  /** Fills an empty box at once. Words in it are asked about first. */
  function fill(offer: Offer, goThere: boolean) {
    if (box.current.trim() && box.current !== offer.idea) {
      setHelp((now) => ({ ...now, offer, said: `Replace your idea? ${offer.idea}` }));
      setOpen(true);
      return;
    }
    setHelp((now) => ({ ...now, offer: null, said: goThere ? null : "Your idea is ready" }));
    onFill(offer.idea, goThere);
  }

  async function writeFromChips(opener: HTMLElement) {
    const answer = await work("chips", () => writeIdeaFromChips({ kind, ageBand, chips }));
    if (answer?.status !== "ready") return;
    // Focus moves only if nobody took it elsewhere, or the next keys typed there would land in the
    // idea. Safari leaves it on nothing after a tap.
    const waiting = document.activeElement === opener || document.activeElement === document.body;
    fill({ from: "chips", idea: answer.idea, opener }, waiting);
  }

  async function inspire() {
    const answer = await work("ideas", () => suggestIdeas({ kind, ageBand }));
    if (answer?.status !== "ready") return;
    setHelp((now) => ({ ...now, ideas: answer.ideas, said: "Your ideas are ready" }));
  }

  function tap(group: ChipGroup, choice: string) {
    setChips(({ [group]: before, ...others }) => (before === choice ? others : { ...others, [group]: choice }));
  }

  const { working, failed, offer, ideas, said } = help;
  const noChips = Object.keys(chips).length === 0;
  const question = (from: Helper) =>
    offer?.from === from && (
      <ReplaceQuestion
        offer={offer}
        onReplace={(taken) => {
          setHelp((now) => ({ ...now, offer: null, said: null }));
          onFill(taken.idea, true);
        }}
        onKeep={({ opener }) => {
          // The question goes away, and focus would go with it.
          opener.focus();
          setHelp((now) => ({ ...now, offer: null, said: null }));
        }}
      />
    );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Always there, and outside the panel, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {said}
      </p>
      <Button
        variant="outline"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="w-full lg:hidden"
      >
        Help me write an idea
        <ChevronDown aria-hidden="true" className={cn(open && "rotate-180")} />
      </Button>
      <Card
        as="section"
        id={id}
        aria-labelledby={`${id}-name`}
        className={cn("flex-col gap-5 p-5 lg:flex lg:p-6", open ? "flex" : "hidden")}
      >
        <div>
          {/* On a phone the button above says it. */}
          <h2 id={`${id}-name`} className="hidden font-display text-2xl leading-tight font-bold lg:block">
            Help me write an idea
          </h2>
          <p className="text-swi-ink-muted lg:mt-1">Pick a few and we will write the idea for you.</p>
        </div>
        {GROUPS_FOR[kind].map((group) => (
          <ChipRow key={group} group={group} chosen={chips[group]} onTap={(choice) => tap(group, choice)} />
        ))}
        <div className="flex flex-col gap-3">
          {/* It keeps focus while it works, so what is said next is heard from here. */}
          <Button
            disabled={working !== null || noChips}
            focusableWhenDisabled={working === "chips"}
            onClick={(event) => writeFromChips(event.currentTarget)}
            className="data-disabled:opacity-50"
          >
            {working === "chips" && <Spinner />}
            Write the idea for me
          </Button>
          {failed === "chips" && <Alert>{WENT_WRONG}</Alert>}
          {question("chips")}
        </div>
        <div className="flex flex-col gap-3 border-t-(length:--swi-border-width) border-swi-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {ideas && <h3 className="font-bold">Inspire me</h3>}
            <Button
              variant="outline"
              disabled={working !== null}
              focusableWhenDisabled={working === "ideas"}
              onClick={inspire}
              className="data-disabled:opacity-50"
            >
              {working === "ideas" && <Spinner />}
              {ideas ? "Three new ideas" : "Inspire me"}
            </Button>
          </div>
          {failed === "ideas" && <Alert>{WENT_WRONG}</Alert>}
          {ideas?.map((one, index) => (
            <button
              key={index}
              type="button"
              onClick={(event) => fill({ from: "ideas", idea: one, opener: event.currentTarget }, true)}
              className="min-h-swi-touch cursor-pointer rounded-swi-field border-(length:--swi-border-width) border-swi-border bg-swi-surface-soft px-3.5 py-3 text-left outline-none wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid disabled:cursor-default disabled:opacity-50"
            >
              {one}
            </button>
          ))}
          {question("ideas")}
        </div>
      </Card>
    </div>
  );
}
