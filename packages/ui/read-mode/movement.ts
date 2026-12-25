import { gsap, shouldSkipAnimations } from "../lib/gsap";

// Every animation of the book. Each function asks shouldSkipAnimations() first, and when it is true
// makes no GSAP call.

export type TurnParts = {
  /** "fade" to and from the cover; "sheet" between pages and the end. */
  kind: "fade" | "sheet";
  forward: boolean;
  from: HTMLElement;
  to: HTMLElement;
  /** An empty element over the sheets, the same size, that React never fills. The folding page is drawn in it. */
  leaf: HTMLElement | null;
};

export type PlayingTurn = {
  /** Jump to the end: onDone is called. */
  finish(): void;
  /** Stop and clean up: onDone is never called. */
  cancel(): void;
};

const FOLD_SECONDS = 1;
const SLIDE_SECONDS = 0.6;
const FADE_SECONDS = 0.4;
const STARS_SECONDS = 0.8;

const LEFT_HALF = "inset(0 50% 0 0)";
const RIGHT_HALF = "inset(0 0 0 50%)";

/** Everything a turn writes on the sheets and the leaf. What is inside a sheet is never touched. */
const TURN_STYLES = "transform,opacity,clipPath,zIndex,perspective";

/** onDone is called exactly once, at once when animations are skipped. */
export function playTurn(parts: TurnParts, onDone: () => void): PlayingTurn {
  if (shouldSkipAnimations()) {
    onDone();
    return { finish() {}, cancel() {} };
  }

  const { kind, from, to, leaf } = parts;
  let over = false;
  const timeline = gsap.timeline({ onComplete: finish });

  function cancel() {
    if (over) return;
    over = true;
    timeline.kill();
    leaf?.replaceChildren();
    gsap.set(leaf ? [from, to, leaf] : [from, to], { clearProps: TURN_STYLES });
  }

  function finish() {
    if (over) return;
    cancel();
    // A frame is painted before React takes the old layer out, and a layer hides nothing under it.
    if (kind === "fade") gsap.set(from, { opacity: 0 });
    onDone();
  }

  if (kind === "fade") {
    addFade(timeline, parts);
  } else if (leaf && window.matchMedia("(orientation: landscape)").matches) {
    addFold(timeline, parts, leaf);
  } else {
    addSlide(timeline, parts);
  }

  return { finish, cancel };
}

function addFade(timeline: gsap.core.Timeline, { from, to }: TurnParts) {
  const how = { duration: FADE_SECONDS, ease: "none" };
  timeline.fromTo(from, { opacity: 1 }, { opacity: 0, ...how }, 0);
  timeline.fromTo(to, { opacity: 0 }, { opacity: 1, ...how }, 0);
}

function addSlide(timeline: gsap.core.Timeline, { forward, from, to }: TurnParts) {
  // The window's width, not the sheet's, so nothing of a sheet stays in view.
  const away = forward ? window.innerWidth : -window.innerWidth;
  const how = { duration: SLIDE_SECONDS, ease: "power2.inOut" };
  timeline.fromTo(from, { x: 0 }, { x: -away, ...how }, 0);
  timeline.fromTo(to, { x: away }, { x: 0, ...how }, 0);
}

/**
 * A paper page folding over the middle. At the bottom `to`, whole; above it the half of `from` that
 * stays still; on top the page that turns, with the other half of `from` on its front and, on its
 * back, the half of `to` that it comes down as. A picture crosses the middle, so each half is a clipped whole.
 */
function addFold(timeline: gsap.core.Timeline, { forward, from, to }: TurnParts, leaf: HTMLElement) {
  const still = forward ? LEFT_HALF : RIGHT_HALF;
  const turning = forward ? RIGHT_HALF : LEFT_HALF;

  const page = document.createElement("div");
  page.setAttribute("aria-hidden", "true");
  page.setAttribute("inert", "");
  Object.assign(page.style, { position: "absolute", inset: "0", transformStyle: "preserve-3d" });
  const back = pageFace(to, still);
  back.style.transform = "rotateY(180deg)";
  page.append(pageFace(from, turning), back);
  leaf.replaceChildren(page);
  // An element scrolls only once it is in the page.
  keepScroll(from, page.children[0]);
  keepScroll(to, page.children[1]);

  leaf.style.perspective = "2200px";
  leaf.style.zIndex = "2";
  from.style.zIndex = "1";
  from.style.clipPath = still;
  to.style.zIndex = "0";

  timeline.fromTo(
    page,
    { rotationY: 0 },
    { rotationY: forward ? -180 : 180, duration: FOLD_SECONDS, ease: "power1.inOut" },
  );
}

function pageFace(sheet: HTMLElement, half: string): HTMLElement {
  const face = document.createElement("div");
  Object.assign(face.style, { position: "absolute", inset: "0", clipPath: half, backfaceVisibility: "hidden" });
  const copy = sheet.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll("[id]")]) element.removeAttribute("id");
  // A copied star has no one to move it or take it away.
  for (const star of copy.querySelectorAll("[data-star]")) star.remove();
  for (const image of copy.querySelectorAll("img")) {
    // Drawn with the first frame, not a moment later.
    image.decoding = "sync";
    // Copied while it was still unseen, it shows itself; one that fails stays unseen.
    image.addEventListener("load", () => {
      image.style.opacity = "1";
    });
  }
  face.append(copy);
  return face;
}

function keepScroll(sheet: HTMLElement, face: Element | undefined) {
  const copies = face?.querySelectorAll("[data-scrolls]");
  sheet.querySelectorAll("[data-scrolls]").forEach((original, index) => {
    const copy = copies?.[index];
    if (copy) copy.scrollTop = original.scrollTop;
  });
}

/** The side of the picture that stays in place while the rest grows. */
const DRIFT_SIDES = ["0% 50%", "100% 50%", "50% 0%", "50% 100%"];

/** Gives back its stop, which leaves the picture where it is. */
export function startDrift(picture: HTMLElement, pageNumber: number): () => void {
  if (shouldSkipAnimations()) return () => {};

  const drift = gsap.fromTo(
    picture,
    { scale: 1, transformOrigin: DRIFT_SIDES[pageNumber % DRIFT_SIDES.length] },
    { scale: 1.07, duration: 20, ease: "sine.inOut", repeat: -1, yoyo: true },
  );
  return () => {
    drift.kill();
  };
}

/** Gives back its stop, which leaves the button as it was. */
export function startPulse(button: HTMLElement): () => void {
  if (shouldSkipAnimations()) return () => {};

  const pulse = gsap.fromTo(
    button,
    { scale: 1 },
    { scale: 1.05, duration: 0.7, ease: "sine.inOut", repeat: -1, yoyo: true },
  );
  return () => {
    pulse.kill();
    gsap.set(button, { clearProps: "transform" });
  };
}

export function bounce(frame: HTMLElement): void {
  if (shouldSkipAnimations()) return;

  // A quick second tap carries on from where the first bounce is.
  gsap.killTweensOf(frame);
  gsap.to(frame, {
    keyframes: [
      { scale: 1.04, duration: 0.14, ease: "power2.out" },
      { scale: 1, duration: 0.21, ease: "power2.in" },
    ],
    onComplete: () => gsap.set(frame, { clearProps: "transform" }),
  });
}

const STAR_COUNT = 8;
const STAR_REACH_PX = 80;
const STARS_FADE_SECONDS = STARS_SECONDS / 3;
const STAR_SHAPE = "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z";

/** `at` is in fractions of the holder, which is a positioned element. */
export function burstStars(holder: HTMLElement, at: { x: number; y: number }): void {
  if (shouldSkipAnimations()) return;

  const stars = Array.from({ length: STAR_COUNT }, () => createStar(at));
  holder.append(...stars);
  const angle = (index: number) => (index / STAR_COUNT) * 2 * Math.PI;
  gsap.fromTo(
    stars,
    { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0.4, opacity: 1 },
    {
      x: (index: number) => Math.cos(angle(index)) * STAR_REACH_PX,
      y: (index: number) => Math.sin(angle(index)) * STAR_REACH_PX,
      scale: 1,
      duration: STARS_SECONDS,
      ease: "power2.out",
      onComplete: () => stars.forEach((star) => star.remove()),
    },
  );
  // On its own, so that they are bright while they fly.
  gsap.to(stars, {
    opacity: 0,
    duration: STARS_FADE_SECONDS,
    delay: STARS_SECONDS - STARS_FADE_SECONDS,
    ease: "none",
  });
}

function createStar(at: { x: number; y: number }): SVGSVGElement {
  const svg = "http://www.w3.org/2000/svg";
  const star = document.createElementNS(svg, "svg");
  star.setAttribute("viewBox", "0 0 24 24");
  star.setAttribute("fill", "currentColor");
  star.setAttribute("aria-hidden", "true");
  star.setAttribute("data-star", "");
  star.setAttribute("class", "pointer-events-none absolute size-6 text-swi-accent");
  star.style.left = `${at.x * 100}%`;
  star.style.top = `${at.y * 100}%`;
  const shape = document.createElementNS(svg, "path");
  shape.setAttribute("d", STAR_SHAPE);
  star.append(shape);
  return star;
}

export function fadeIn(element: HTMLElement): void {
  if (shouldSkipAnimations()) return;

  gsap.fromTo(
    element,
    { opacity: 0 },
    {
      opacity: 1,
      duration: FADE_SECONDS,
      ease: "none",
      onComplete: () => gsap.set(element, { clearProps: "opacity" }),
    },
  );
}

/** Stops what is still moving inside an element that is about to go: a bounce, the stars, a fade. */
export function stopMovement(within: HTMLElement): void {
  if (shouldSkipAnimations()) return;

  for (const tween of gsap.getTweensOf([...within.querySelectorAll("*")])) tween.kill();
}
