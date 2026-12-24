import { gsap } from "gsap";

// The one way to GSAP (tests/gsap-access.test.ts). GSAP is for Read mode only: page turns and
// gentle movement. Every animation asks shouldSkipAnimations() first.

/** True when the reader asked for reduced motion, or when there is no browser to ask. */
export function shouldSkipAnimations(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export { gsap };
