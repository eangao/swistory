import { useEffect, useId, useRef } from "react";
import type { StoryKind } from "@swistory/shared/db/values";
import { Alert } from "@swistory/ui/components/alert";
import { Badge } from "@swistory/ui/components/badge";
import { Button } from "@swistory/ui/components/button";
import { Card } from "@swistory/ui/components/card";
import { outOfDateNote, PLAN_MAX, planBadge, type PlanView, type ReadyPlan } from "@/lib/create-state";
import { Spinner } from "./spinner";
import { TextBox } from "./text-box";
import { NO_PASSAGE, WENT_WRONG } from "./trouble";

/** What to write in place of the choices on the screen. */
type Change = { kind?: StoryKind; idea?: string };
type PlanActions = {
  /** Asks first when the grown-up changed the plan. */
  onWrite: (change?: Change) => void;
  onReplace: () => void;
  onKeepMine: () => void;
  onEdit: (text: string) => void;
  onLeave: () => void;
  onKeep: () => void;
  /** Takes the card away and goes back to the idea. */
  onNewIdea: () => void;
};
/** Why a start refused this plan. A new one each time, so that each is read out. */
export type Refusal = { reason: string };

/** Asked before a new version takes the place of the grown-up's own words. */
function ReplaceQuestion({ onReplace, onKeepMine }: Pick<PlanActions, "onReplace" | "onKeepMine">) {
  const question = useRef<HTMLParagraphElement>(null);

  // The button pressed may be far from here, and the question should be read first.
  useEffect(() => question.current?.focus(), []);

  return (
    <div className="flex flex-col gap-3 rounded-swi-field border-(length:--swi-border-width) border-swi-accent-border bg-swi-surface p-4">
      <div className="flex flex-col gap-1">
        <p
          ref={question}
          tabIndex={-1}
          className="rounded-swi-chip font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          Replace your story plan?
        </p>
        <p>A new version will take the place of the words you have now.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onReplace}>
          Replace it
        </Button>
        <Button size="sm" variant="outline" onClick={onKeepMine}>
          Keep mine
        </Button>
      </div>
    </div>
  );
}

function PlanEditor({
  plan,
  outOfDate,
  refusal,
  replacing,
  onWrite,
  onReplace,
  onKeepMine,
  onEdit,
  onLeave,
  onKeep,
}: { plan: ReadyPlan; outOfDate: boolean; refusal: Refusal | null; replacing: boolean } & Omit<PlanActions, "onNewIdea">) {
  const id = useId();
  const refused = useRef<HTMLDivElement>(null);
  const empty = !plan.text.trim();
  const note = outOfDate && plan.writtenFor ? outOfDateNote(plan.writtenFor) : null;

  // The start button is far below, so the reason is brought to the grown-up.
  useEffect(() => {
    if (refusal) refused.current?.focus();
  }, [refusal]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={id} className="flex-[1_1_12rem] font-bold">
          Story plan, made from your idea
        </label>
        <Badge className="bg-swi-surface wrap-anywhere">{planBadge(plan)}</Badge>
      </div>
      {replacing && <ReplaceQuestion onReplace={onReplace} onKeepMine={onKeepMine} />}
      {plan.failed && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>{WENT_WRONG}</Alert>
          <Button variant="outline" onClick={() => onWrite()}>
            Try again
          </Button>
        </div>
      )}
      <TextBox
        id={id}
        rows={8}
        max={PLAN_MAX}
        value={plan.text}
        onChange={(event) => onEdit(event.target.value)}
        onBlur={onLeave}
        aria-invalid={empty || refusal ? true : undefined}
        aria-describedby={`${id}-hint`}
      />
      {empty && <Alert>A story plan cannot be empty</Alert>}
      {refusal && (
        <Alert ref={refused} tabIndex={-1} className="wrap-anywhere">
          {refusal.reason}
        </Alert>
      )}
      <div className={note ? "flex flex-col gap-3 rounded-swi-field bg-swi-surface p-3" : "contents"}>
        {/* Always there, so a screen reader hears what is put into it. The notice itself is then no status. */}
        <div role="status" className={note ? undefined : "sr-only"}>
          {note && (
            <Alert tone="notice" role={undefined}>
              {note}
            </Alert>
          )}
        </div>
        {note && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onWrite()}>
              Write it again
            </Button>
            <Button size="sm" variant="outline" onClick={onKeep}>
              Keep this plan
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => onWrite()}>
          Try another version
        </Button>
        <p id={`${id}-hint`} className="text-sm text-swi-ink-muted">
          You can change these words. Your book is made from this plan.
        </p>
      </div>
    </>
  );
}

function CharacterInstead({ onWrite }: Pick<PlanActions, "onWrite">) {
  return (
    <Button
      variant="outline"
      onClick={() => onWrite({ kind: "character" })}
      className="max-w-full self-start py-2 text-left whitespace-normal"
    >
      Make it a character-building story instead
    </Button>
  );
}

function NoMatch({ plan, onWrite }: { plan: Extract<PlanView, { step: "no_match" }> } & Pick<PlanActions, "onWrite">) {
  return (
    <>
      <div role="alert" className="flex flex-col gap-2">
        <h2 className="font-display text-2xl leading-tight font-bold">We could not find this story in the Bible</h2>
        <p>Bible stories here always stay true to the Bible. You could choose one of these instead:</p>
      </div>
      {plan.passages.map(({ reference, firstWords }) => (
        <button
          key={reference}
          type="button"
          onClick={() => onWrite({ idea: `The story in ${reference}` })}
          className="flex min-h-swi-touch cursor-pointer flex-col gap-0.5 rounded-swi-field border-(length:--swi-border-width) border-swi-border-strong bg-swi-surface px-4 py-3 text-left outline-none wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          <span className="font-bold">{reference}</span>{" "}
          <span className="text-sm text-swi-ink-muted">{firstWords}</span>
        </button>
      ))}
      <CharacterInstead onWrite={onWrite} />
    </>
  );
}

function statusOf(plan: PlanView): string | null {
  if (plan.step === "writing") return "Writing your story plan...";
  // Not for a reopened draft, which was ready all along.
  return plan.step === "ready" && plan.writtenFor && !plan.failed ? "Your story plan is ready" : null;
}

/** The plan, or why there is none (the design, section 6). */
export function PlanCard({
  plan,
  outOfDate,
  refusal,
  replacing,
  ...actions
}: { plan: PlanView; outOfDate: boolean; refusal: Refusal | null; replacing: boolean } & PlanActions) {
  const card = useRef<HTMLDivElement>(null);
  // The button pressed in here goes away, and focus would go with it.
  const stay =
    <A extends unknown[]>(act: (...given: A) => void) =>
    (...given: A) => {
      card.current?.focus();
      act(...given);
    };
  const onWrite = stay(actions.onWrite);

  return (
    <>
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {statusOf(plan)}
      </p>
      {plan.step !== "hidden" && (
        <Card
          as="section"
          ref={card}
          tabIndex={-1}
          aria-label="Your story plan"
          className="flex flex-col gap-3 border-swi-accent-border bg-swi-accent-tint p-5 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-swi-primary focus-visible:outline-solid"
        >
          {plan.step === "writing" && (
            <p aria-hidden="true" className="flex items-center gap-3 text-lg font-bold">
              <Spinner />
              Writing your story plan...
            </p>
          )}
          {plan.step === "ready" && (
            <PlanEditor
              plan={plan}
              outOfDate={outOfDate}
              refusal={refusal}
              replacing={replacing}
              onWrite={onWrite}
              onReplace={stay(actions.onReplace)}
              onKeepMine={stay(actions.onKeepMine)}
              onEdit={actions.onEdit}
              onLeave={actions.onLeave}
              onKeep={stay(actions.onKeep)}
            />
          )}
          {plan.step === "no_match" && <NoMatch plan={plan} onWrite={onWrite} />}
          {plan.step === "no_passage" && (
            <>
              <Alert>{NO_PASSAGE[plan.reason]}</Alert>
              <CharacterInstead onWrite={onWrite} />
            </>
          )}
          {plan.step === "declined" && (
            <>
              <Alert className="wrap-anywhere">{plan.reason}</Alert>
              <Button variant="outline" onClick={actions.onNewIdea} className="self-start">
                Try a different idea
              </Button>
            </>
          )}
          {plan.step === "error" && (
            <>
              <Alert>{WENT_WRONG}</Alert>
              <Button variant="outline" onClick={() => onWrite()} className="self-start">
                Try again
              </Button>
            </>
          )}
        </Card>
      )}
    </>
  );
}
