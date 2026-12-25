"use client";

import { useSyncExternalStore } from "react";
import { shouldSkipAnimations } from "../lib/gsap";

function onSettingChange(changed: () => void): () => void {
  // An old browser can say what the setting is, but not when it changes.
  const setting = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  setting?.addEventListener?.("change", changed);
  return () => setting?.removeEventListener?.("change", changed);
}

/** `shouldSkipAnimations()`, for movement that lasts: it follows the device's setting as it changes. */
export function useSkipsAnimations(): boolean {
  return useSyncExternalStore(onSettingChange, shouldSkipAnimations, () => true);
}
