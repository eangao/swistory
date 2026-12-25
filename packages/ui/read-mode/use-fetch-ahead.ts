"use client";

import { useEffect, useRef } from "react";
import type { ReadBook } from "./read-book";

/** Fetches the picture and the voice of the page after `place`, so that a turn does not wait. */
export function useFetchAhead(book: ReadBook, place: number): void {
  const nextPage = book.pages[place];
  const pictureUrl = nextPage?.picture.url;
  const voiceUrl = nextPage?.narration?.url;
  // Held, so that the browser does not drop them on the way.
  const pictureRef = useRef<HTMLImageElement | null>(null);
  const soundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!pictureUrl) return;
    const picture = new Image();
    picture.src = pictureUrl;
    pictureRef.current = picture;
  }, [pictureUrl]);

  useEffect(() => {
    if (!voiceUrl) return;
    // Never played: the book has one voice, and a phone lets only that one sound.
    const sound = new Audio();
    sound.preload = "auto";
    sound.src = voiceUrl;
    soundRef.current = sound;
  }, [voiceUrl]);

  // Only when Read mode goes: on a turn, the voice is about to use what was fetched.
  useEffect(
    () => () => {
      soundRef.current?.removeAttribute("src");
      soundRef.current?.load();
    },
    [],
  );
}
