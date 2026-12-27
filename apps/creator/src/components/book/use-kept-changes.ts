"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import type { BookView } from "@swistory/story-engine/contract";
import { MOST_QUESTIONS } from "@/lib/book-limits";

// What a grown-up typed on the review screen and has not saved. It is kept for this tab, so it is
// still there after another page, another screen, or a reload.

export type Changes = { words: Record<string, string>; labels: Record<string, string>; questions: string[] | null };

const NONE: Changes = { words: {}, labels: {}, questions: null };
const keyOf = (bookId: string) => `swistory:review:${bookId}`;
const keptSchema = z.object({
  words: z.record(z.string(), z.string()),
  labels: z.record(z.string(), z.string()),
  questions: z.array(z.string()).max(MOST_QUESTIONS).nullable(),
});

const isNothing = ({ words, labels, questions }: Changes) =>
  questions === null && Object.keys(words).length === 0 && Object.keys(labels).length === 0;

/** A browser may refuse storage, be out of room, or hold anything in it. What was typed is then only not kept. */
function readKept(key: string): Changes {
  try {
    return keptSchema.safeParse(JSON.parse(window.sessionStorage.getItem(key) ?? "null")).data ?? NONE;
  } catch {
    return NONE;
  }
}

function writeKept(key: string, changes: Changes) {
  try {
    if (isNothing(changes)) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(changes));
  } catch {
    // Nothing to do without storage.
  }
}

/** A space at an end is no change: it is not saved either. */
const isSame = (one: string, other: string) => one.trim() === other.trim();
const isSameList = (one: string[], other: string[]) =>
  one.length === other.length && one.every((text, index) => isSame(text, other[index]!));

/**
 * What of a typed text stays when the book is read again. `was` is what was saved before, undefined
 * when that is not known. What was no change, or is what is saved now, goes: it would hide later words.
 */
function stays<T>(typed: T, now: T, was: T | undefined, same: (one: T, other: T) => boolean): boolean {
  if (was !== undefined && same(was, now)) return true;
  return !same(typed, now) && (was === undefined || !same(typed, was));
}

function settle(changes: Changes, now: BookView, before: BookView | null): Changes {
  if (isNothing(changes)) return changes;
  const kept = (typed: Record<string, string>, savedOf: (page: BookView["pages"][number]) => string) =>
    Object.fromEntries(
      now.pages.flatMap((page) => {
        const text = typed[page.id];
        const was = before?.pages.find(({ id }) => id === page.id);
        return text !== undefined && stays(text, savedOf(page), was && savedOf(was), isSame) ? [[page.id, text]] : [];
      }),
    );
  const { questions } = changes;
  return {
    words: kept(changes.words, (page) => page.text),
    labels: kept(changes.labels, (page) => page.tapTarget.label),
    questions: questions && stays(questions, now.questions, before?.questions, isSameList) ? questions : null,
  };
}

/** `typed` with one text more, or without it when it is what is saved. */
function put(typed: Record<string, string>, pageId: string, text: string, saved: string | undefined) {
  if (text !== saved) return { ...typed, [pageId]: text };
  return Object.fromEntries(Object.entries(typed).filter(([id]) => id !== pageId));
}

const never = () => () => {};

/** What is typed and not saved. A change equal to what is saved drops out. Kept in sessionStorage by book id. */
export function useKeptChanges(book: BookView): {
  changes: Changes;
  setWords(pageId: string, text: string): void;
  setLabel(pageId: string, text: string): void;
  /** Null puts back what is saved. */
  setQuestions(list: string[] | null): void;
  isUnsaved: boolean;
  isPageUnsaved(pageId: string): boolean;
} {
  const key = keyOf(book.id);
  // False while the page is still what the server drew, which knows nothing of this tab.
  const isInBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [isRead, setIsRead] = useState(false);
  const [shown, setShown] = useState(book);
  const [changes, setChanges] = useState(NONE);

  // Set while drawing, so that no old words are ever seen in between.
  if (isInBrowser && !isRead) {
    setIsRead(true);
    setChanges(settle(readKept(key), book, null));
    setShown(book);
  } else if (shown !== book) {
    setShown(book);
    setChanges(settle(changes, book, shown));
  }

  useEffect(() => {
    if (isRead) writeKept(key, changes);
  }, [key, isRead, changes]);

  const isPageUnsaved = (pageId: string) => {
    const page = book.pages.find(({ id }) => id === pageId);
    if (!page) return false;
    const { words, labels } = changes;
    return !isSame(words[pageId] ?? page.text, page.text) || !isSame(labels[pageId] ?? page.tapTarget.label, page.tapTarget.label);
  };
  const isUnsaved =
    book.pages.some(({ id }) => isPageUnsaved(id)) || !isSameList(changes.questions ?? book.questions, book.questions);

  useEffect(() => {
    if (!isUnsaved) return;
    const onClose = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onClose);
    return () => window.removeEventListener("beforeunload", onClose);
  }, [isUnsaved]);

  const savedPage = (pageId: string) => book.pages.find(({ id }) => id === pageId);
  return {
    changes,
    setWords: (pageId, text) =>
      setChanges((now) => ({ ...now, words: put(now.words, pageId, text, savedPage(pageId)?.text) })),
    setLabel: (pageId, text) =>
      setChanges((now) => ({ ...now, labels: put(now.labels, pageId, text, savedPage(pageId)?.tapTarget.label) })),
    setQuestions: (list) =>
      setChanges((now) => ({
        ...now,
        questions: list && JSON.stringify(list) !== JSON.stringify(book.questions) ? list : null,
      })),
    isUnsaved,
    isPageUnsaved,
  };
}

export type KeptChanges = ReturnType<typeof useKeptChanges>;
