"use client";

import { useReducer, useRef, useState, type MouseEvent } from "react";
import type { JesusDepiction, StoryKind } from "@swistory/shared/db/values";
import { useAsk } from "@/components/use-ask";
import {
  choicesOf,
  createReducer,
  firstState,
  hasOwnWords,
  isOutOfDate,
  type CreateAction,
  type DraftChoices,
  type OpenDraft,
} from "@/lib/create-state";
import type { BookCosts } from "@/server/book-costs";
import { startStoryBook, writeStoryPlan } from "@/server/create-actions";
import type { StartAnswer } from "@/server/drafts";
import type { StylePictures } from "@/server/style-pictures";
import { BookChoices } from "./book-choices";
import { IdeaCard } from "./idea-card";
import { IdeaHelpers } from "./idea-helpers";
import { JesusLine } from "./jesus-line";
import { KindPicker } from "./kind-picker";
import { PlanCard } from "./plan-card";
import { SavedLine } from "./saved-line";
import { StartButton } from "./start-button";
import { useDraftSaver } from "./use-draft-saver";
import { useKeptIdea } from "./use-kept-idea";

/**
 * The Create screen. The rules are in create-state.ts, the saving in use-draft-saver.ts; this joins
 * them to the parts. `draft` is read once: a save draws the page again while the grown-up types on.
 */
export function CreateScreen({
  draft,
  costs,
  jesus,
  stylePictures,
}: {
  draft: OpenDraft | null;
  costs: BookCosts;
  /** The family's setting, for the line by the picture styles. */
  jesus: JesusDepiction;
  stylePictures: StylePictures;
}) {
  const [state, dispatch] = useReducer(createReducer, draft, firstState);
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<StartAnswer | null>(null);
  /** "Replace your story plan?" is on the screen. */
  const [replacing, setReplacing] = useState(false);
  const ask = useAsk();
  const ideaBox = useRef<HTMLTextAreaElement>(null);
  const lastRequest = useRef(0);
  /** Set at once, where `starting` waits for the next render. */
  const pressed = useRef(false);
  /** The link to Settings waits for a save. */
  const leaving = useRef(false);

  const { plan } = state;
  const choices = choicesOf(state);
  const writing = plan.step === "writing";
  const saver = useDraftSaver({ choices, draft });
  const landed = saver.bookId !== null && (saver.state === "idle" || saver.state === "saved");
  useKeptIdea({
    bookId: saver.bookId,
    kind: state.kind,
    idea: state.idea,
    // With no plan nothing is saved, so a reload would lose what is typed.
    keep: choices === null || !landed,
    onFound: ({ kind, idea }) => {
      dispatch({ type: "kind", kind });
      dispatch({ type: "idea", idea });
    },
  });

  /** A change to the book. What the last start said was about the book before it. */
  function change(action: CreateAction) {
    setRefusal(null);
    setReplacing(false);
    dispatch(action);
  }

  async function write(given: { kind?: StoryKind; idea?: string } = {}) {
    if (writing) return;
    const asked = {
      bookId: saver.bookId,
      kind: given.kind ?? state.kind,
      // An emptied box still has the idea its plan came from.
      idea: given.idea ?? (state.idea.trim() ? state.idea : state.planIdea),
      ageBand: state.ageBand,
      pageCount: state.pageCount,
    };
    const request = ++lastRequest.current;
    change({ type: "write", request, ...given });
    const answer = await ask(() => writeStoryPlan(asked), { status: "error", otherVersion: null });
    if (answer) dispatch({ type: "answer", request, answer });
  }

  /** Words the grown-up wrote are not replaced without a yes. */
  function askOrWrite(given?: { kind?: StoryKind; idea?: string }) {
    if (hasOwnWords(state)) setReplacing(true);
    else void write(given);
  }

  /** Null when the draft could not be saved for the first time: the saved line says why. */
  async function saveAndStart(given: DraftChoices): Promise<StartAnswer | null> {
    const bookId = await saver.hold();
    if (bookId !== null) return startStoryBook({ bookId, choices: given });
    return saver.bookId === null ? null : { status: "gone" };
  }

  async function start() {
    if (pressed.current || !choices) return;
    pressed.current = true;
    setStarting(true);
    setRefusal(null);
    setReplacing(false);
    const ended = await ask(async () => ({ refusal: await saveAndStart(choices) }), { refusal: { status: "error" } });
    // On the way to the book the screen stays as it is, with the button off.
    if (!ended) return;
    saver.release();
    pressed.current = false;
    setStarting(false);
    setRefusal(ended.refusal);
  }

  /**
   * The link to Settings is a full load, which would cut off a save on its way. So the save ends
   * first, and then the link is pressed again. One that failed is left to the browser's own question.
   */
  async function leave(event: MouseEvent<HTMLAnchorElement>) {
    const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    const saving = saver.state === "waiting" || saver.state === "saving";
    if (elsewhere || !saving || pressed.current) return;
    event.preventDefault();
    if (leaving.current) return;
    leaving.current = true;

    const link = event.currentTarget;
    const ended = await ask(async () => {
      // Waits for the save on its way. What is newer goes after it, and is waited for too.
      await saver.hold();
      if (pressed.current) return true;
      saver.release();
      await saver.hold();
      return true;
    }, true);
    leaving.current = false;
    // Sent to sign in, or the book is being started, which now has the saving in its hands.
    if (!ended || pressed.current) return;
    // Gone with a change of the kind: the grown-up works on.
    if (link.isConnected) link.click();
    saver.release();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[auto_1fr] lg:gap-x-8">
      {/* Nothing changes while a book starts. The fieldsets only do that: they are not groups. */}
      <fieldset role="none" disabled={starting} className="contents">
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
          <div>
            <h1 className="font-display text-4xl leading-tight font-bold">What story shall we make?</h1>
            <p className="mt-1 text-lg text-swi-ink-muted">Choose the kind of story, then tell us your idea.</p>
          </div>
          <KindPicker kind={state.kind} onChoose={(kind) => change({ type: "kind", kind })} />
          <IdeaCard
            kind={state.kind}
            idea={state.idea}
            otherVersion={state.otherVersion}
            writing={writing}
            boxRef={ideaBox}
            onChange={(idea) => dispatch({ type: "idea", idea })}
            onLeave={saver.flush}
            onWrite={() => askOrWrite()}
          />
        </div>
        {/* Under the idea on a phone, the right column on a desktop. */}
        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <IdeaHelpers
            kind={state.kind}
            ageBand={state.ageBand}
            idea={state.idea}
            onFill={(idea, goThere) => {
              dispatch({ type: "idea", idea });
              if (goThere) ideaBox.current?.focus();
            }}
          />
        </div>
      </fieldset>
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-2">
        <fieldset role="none" disabled={starting} className="contents">
          <PlanCard
            plan={plan}
            outOfDate={isOutOfDate(state)}
            refusal={refusal?.status === "declined" ? refusal : null}
            replacing={replacing}
            onWrite={askOrWrite}
            onReplace={() => write()}
            onKeepMine={() => setReplacing(false)}
            onEdit={(text) => change({ type: "plan", text })}
            onLeave={saver.flush}
            onKeep={() => dispatch({ type: "keep" })}
            onNewIdea={() => {
              change({ type: "clear" });
              ideaBox.current?.focus();
            }}
          />
          <SavedLine state={saver.state} bookId={saver.bookId} hasPlan={choices !== null} onRetry={saver.flush} />
          <BookChoices
            ageBand={state.ageBand}
            pageCount={state.pageCount}
            styleId={state.styleId}
            suggested={plan.step === "ready" ? plan.suggested : []}
            hasPlan={plan.step === "ready"}
            costs={costs}
            stylePictures={stylePictures}
            jesusLine={state.kind === "bible" && <JesusLine jesus={jesus} onLeave={leave} />}
            onAge={(ageBand) => change({ type: "age", ageBand })}
            onLength={(pageCount) => change({ type: "length", pageCount })}
            onStyle={(styleId) => change({ type: "style", styleId })}
          />
        </fieldset>
        <StartButton
          cost={costs[state.pageCount]}
          hasPlan={choices !== null}
          planShown={plan.step === "ready"}
          starting={starting}
          trouble={refusal && refusal.status !== "declined" ? refusal.status : null}
          bookId={saver.bookId}
          onStart={start}
        />
      </div>
    </div>
  );
}
