"use client";

import { useReducer, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { StoryKind } from "@swistory/shared/db/values";
import {
  choicesOf,
  createReducer,
  firstState,
  isOutOfDate,
  type CreateAction,
  type OpenDraft,
  type PlanAnswer,
} from "@/lib/create-state";
import type { BookCosts } from "@/server/book-costs";
import { startStoryBook, writeStoryPlan } from "@/server/create-actions";
import type { StartAnswer } from "@/server/drafts";
import { BookChoices } from "./book-choices";
import { IdeaCard } from "./idea-card";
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
export function CreateScreen({ draft, costs }: { draft: OpenDraft | null; costs: BookCosts }) {
  const [state, dispatch] = useReducer(createReducer, draft, firstState);
  const [starting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<StartAnswer | null>(null);
  const [, startTransition] = useTransition();
  const ideaBox = useRef<HTMLTextAreaElement>(null);
  const lastRequest = useRef(0);
  /** Set at once, where `starting` waits for the next render. */
  const pressed = useRef(false);

  const { plan } = state;
  const choices = choicesOf(state);
  const writing = plan.step === "writing";
  const saver = useDraftSaver({ choices, draft });
  useKeptIdea({
    kind: state.kind,
    idea: state.idea,
    keep: saver.bookId === null,
    onFound: ({ kind, idea }) => {
      dispatch({ type: "kind", kind });
      dispatch({ type: "idea", idea });
    },
  });

  /** A change to the book. What the last start said was about the book before it. */
  function change(action: CreateAction) {
    setRefusal(null);
    dispatch(action);
  }

  function write(given: { kind?: StoryKind; idea?: string } = {}) {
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
    startTransition(async () => {
      let answer: PlanAnswer = { status: "error", otherVersion: null };
      try {
        answer = await writeStoryPlan(asked);
      } catch (error) {
        // A redirect arrives as an error, and is Next's. Anything else is an answer that never came.
        unstable_rethrow(error);
      }
      dispatch({ type: "answer", request, answer });
    });
  }

  function start() {
    if (pressed.current || !choices) return;
    pressed.current = true;
    setStarting(true);
    setRefusal(null);
    startTransition(async () => {
      let answer: StartAnswer = { status: "error" };
      try {
        const bookId = await saver.hold();
        if (bookId !== null) answer = await startStoryBook({ bookId, choices });
        // With no draft before the press, the first save failed. Otherwise the draft was deleted.
        else if (saver.bookId !== null) answer = { status: "gone" };
      } catch (error) {
        // On the way to the book the screen stays as it is, with the button off.
        unstable_rethrow(error);
      }
      saver.release();
      pressed.current = false;
      setStarting(false);
      setRefusal(answer);
    });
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
            onWrite={() => write()}
          />
        </div>
      </fieldset>
      {/* The idea helpers go here: under the idea on a phone, the right column on a desktop. */}
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-2">
        <fieldset role="none" disabled={starting} className="contents">
          <PlanCard
            plan={plan}
            outOfDate={isOutOfDate(state)}
            refusal={refusal?.status === "declined" ? refusal : null}
            onWrite={write}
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
            onAge={(ageBand) => change({ type: "age", ageBand })}
            onLength={(pageCount) => change({ type: "length", pageCount })}
            onStyle={(styleId) => change({ type: "style", styleId })}
          />
        </fieldset>
        <StartButton
          cost={costs[state.pageCount]}
          hasPlan={choices !== null}
          starting={starting}
          trouble={refusal && refusal.status !== "declined" ? refusal.status : null}
          bookId={saver.bookId}
          onStart={start}
        />
      </div>
    </div>
  );
}
