/** @vitest-environment jsdom */
import { gsap } from "../lib/gsap";
import { bounce, burstStars, fadeIn, playTurn, startDrift, startPulse, stopMovement, type TurnParts } from "./movement";

const DRIFT = "translate(3px, 0px) scale(1.03)";

function device({ reducedMotion = false, landscape = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches:
      (query === "(prefers-reduced-motion: reduce)" && reducedMotion) ||
      (query === "(orientation: landscape)" && landscape),
  }));
}

function sheet(name: string): HTMLElement {
  const element = document.createElement("section");
  element.id = name;
  element.innerHTML = `
    <div data-picture style="transform: ${DRIFT}"><img id="${name}-image" alt=""></div>
    <div data-scrolls id="${name}-words">${name}</div>`;
  document.body.append(element);
  return element;
}

function add(tag = "div"): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

const part = (inside: Element, selector: string) => inside.querySelector<HTMLElement>(selector)!;

/** What GSAP is playing now: whole turns, or single movements. */
const playing = () => gsap.globalTimeline.getChildren(false);

/** Ends what is playing the way the clock does. */
const letItEnd = () => playing().forEach((animation) => animation.progress(1));

function expectClean(...elements: HTMLElement[]) {
  for (const element of elements) {
    expect(element.style.transform).toBe("");
    expect(element.style.opacity).toBe("");
    expect(element.style.clipPath).toBe("");
    expect(element.style.zIndex).toBe("");
    expect(element.style.perspective).toBe("");
  }
}

/** A finished turn leaves nothing behind, but for a layer that faded out: it stays unseen until it is taken out. */
function expectFinished({ kind, from, to, leaf }: Omit<TurnParts, "forward" | "leaf"> & { leaf: HTMLElement }) {
  expect(from.style.opacity).toBe(kind === "fade" ? "0" : "");
  from.style.opacity = "";
  expectClean(from, to, leaf);
}

beforeEach(() => {
  device();
});

afterEach(() => {
  playing().forEach((animation) => animation.kill());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function turn(parts: Partial<Pick<TurnParts, "kind" | "forward">> = {}) {
  const all = { kind: "sheet" as const, forward: true, ...parts, from: sheet("from"), to: sheet("to"), leaf: add() };
  const onDone = vi.fn();
  return { ...all, onDone, start: () => playTurn(all, onDone) };
}

describe("with reduced motion", () => {
  it("moves nothing, and a turn is done at once", () => {
    device({ reducedMotion: true });
    const calls = (["timeline", "to", "fromTo", "from", "set", "killTweensOf", "getTweensOf"] as const).map((name) =>
      vi.spyOn(gsap, name),
    );
    const element = add();

    for (const kind of ["sheet", "fade"] as const) {
      const { start, leaf, onDone } = turn({ kind });
      const played = start();
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(leaf.childElementCount).toBe(0);

      played.finish();
      played.cancel();
      expect(onDone).toHaveBeenCalledTimes(1);
    }
    startDrift(element, 1)();
    startPulse(element)();
    bounce(element);
    burstStars(element, { x: 0.5, y: 0.5 });
    fadeIn(element);
    stopMovement(document.body);

    expect(element.childElementCount).toBe(0);
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });
});

describe.each([
  { name: "fade", kind: "fade", landscape: true, seconds: 0.4 },
  { name: "slide", kind: "sheet", landscape: false, seconds: 0.6 },
  { name: "fold", kind: "sheet", landscape: true, seconds: 1 },
] as const)("the $name", ({ kind, landscape, seconds }) => {
  describe.each([true, false])("forward: %s", (forward) => {
    beforeEach(() => {
      device({ landscape });
    });

    it("takes its time, then cleans up and is done once", () => {
      const { start, from, to, leaf, onDone } = turn({ kind, forward });
      start();
      expect(playing()).toHaveLength(1);
      expect(playing()[0]!.duration()).toBeCloseTo(seconds);
      playing()[0]!.progress(0.5);
      expect(onDone).not.toHaveBeenCalled();

      letItEnd();

      expect(onDone).toHaveBeenCalledTimes(1);
      expectFinished({ kind, from, to, leaf });
      expect(leaf.childElementCount).toBe(0);
    });

    it("finishes early, once", () => {
      const { start, from, to, leaf, onDone } = turn({ kind, forward });
      const played = start();
      playing()[0]!.progress(0.5);
      played.finish();

      expect(onDone).toHaveBeenCalledTimes(1);
      expectFinished({ kind, from, to, leaf });
      expect(leaf.childElementCount).toBe(0);
      expect(playing()).toHaveLength(0);

      played.finish();
      played.cancel();
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("cleans up when it is cancelled, and is never done", () => {
      const { start, from, to, leaf, onDone } = turn({ kind, forward });
      const played = start();
      playing()[0]!.progress(0.5);
      played.cancel();
      played.finish();

      expect(onDone).not.toHaveBeenCalled();
      expectClean(from, to, leaf);
      expect(leaf.childElementCount).toBe(0);
      expect(playing()).toHaveLength(0);
    });

    it("leaves the drift of the pictures alone", () => {
      const { start, from, to } = turn({ kind, forward });
      const played = start();
      playing()[0]!.progress(0.5);
      played.finish();

      expect(part(from, "[data-picture]").style.transform).toBe(DRIFT);
      expect(part(to, "[data-picture]").style.transform).toBe(DRIFT);
    });
  });
});

describe("when the device asks for less motion on the way", () => {
  it.each([
    { kind: "fade", landscape: true },
    { kind: "sheet", landscape: false },
    { kind: "sheet", landscape: true },
  ] as const)("a turn still finishes and cancels cleanly ($kind, landscape: $landscape)", ({ kind, landscape }) => {
    for (const stop of ["finish", "cancel"] as const) {
      device({ landscape });
      const { start, from, to, leaf, onDone } = turn({ kind });
      const played = start();
      playing()[0]!.progress(0.5);
      device({ landscape, reducedMotion: true });
      played[stop]();

      expect(onDone).toHaveBeenCalledTimes(stop === "finish" ? 1 : 0);
      if (stop === "finish") expectFinished({ kind, from, to, leaf });
      else expectClean(from, to, leaf);
      expect(leaf.childElementCount).toBe(0);
      expect(playing()).toHaveLength(0);
    }
  });

  it("a drift and a pulse still stop", () => {
    const [picture, button] = [add(), add("button")];
    const [stopDrift, stopPulse] = [startDrift(picture, 1), startPulse(button)];
    playing().forEach((animation) => animation.totalTime(0.5));
    device({ reducedMotion: true });
    stopDrift();
    stopPulse();

    expect(playing()).toHaveLength(0);
    expect(button.style.transform).toBe("");
  });
});

describe("the fade", () => {
  it("starts from the leaving layer alone, and puts nothing in the leaf", () => {
    const { start, from, to, leaf } = turn({ kind: "fade" });
    start();

    expect(to.style.opacity).toBe("0");
    expect(leaf.childElementCount).toBe(0);
    playing()[0]!.progress(0.5);
    expect(Number(from.style.opacity)).toBeCloseTo(0.5);
    expect(Number(to.style.opacity)).toBeCloseTo(0.5);
  });
});

describe("the end of a fade", () => {
  // React takes the old layer out only after the next frame is painted.
  it.each(["by itself", "early"])("has the leaving layer unseen when it is told, and the arriving one whole (%s)", (how) => {
    const { from, to, onDone, start } = turn({ kind: "fade" });
    let seen: string[] = [];
    onDone.mockImplementation(() => {
      seen = [from.style.opacity, to.style.opacity];
    });
    const played = start();
    playing()[0]!.progress(0.5);
    if (how === "early") played.finish();
    else letItEnd();

    expect(seen).toEqual(["0", ""]);
    played.cancel();
    expect(from.style.opacity).toBe("0");
  });
});

describe("the slide", () => {
  it.each([
    { forward: true, side: 1 },
    { forward: false, side: -1 },
  ])("brings the sheet in from the side it comes from (forward: $forward)", ({ forward, side }) => {
    device({ landscape: false });
    const { start, from, to, leaf } = turn({ forward });
    start();

    expect(to.style.transform).toContain(`${side * window.innerWidth}px`);
    expect(leaf.childElementCount).toBe(0);
    playing()[0]!.progress(0.999);
    expect(Number(gsap.getProperty(from, "x")) * side).toBeLessThan(-0.9 * window.innerWidth);
  });

  it("stands in for the fold when there is no leaf", () => {
    const { from, to, onDone } = turn();
    const played = playTurn({ kind: "sheet", forward: true, from, to, leaf: null }, onDone);

    expect(to.style.transform).toContain(`${window.innerWidth}px`);
    played.finish();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe("the fold", () => {
  it.each([
    { forward: true, still: "inset(0 50% 0 0)", turning: "inset(0 0 0 50%)", angle: -180 },
    { forward: false, still: "inset(0 0 0 50%)", turning: "inset(0 50% 0 0)", angle: 180 },
  ])("turns half a sheet over the middle (forward: $forward)", ({ forward, still, turning, angle }) => {
    const { start, from, to, leaf } = turn({ forward });
    start();
    const page = leaf.firstElementChild as HTMLElement;
    const [front, back] = [...page.children] as HTMLElement[];

    expect(page.children).toHaveLength(2);
    expect(front!.textContent).toContain("from");
    expect(back!.textContent).toContain("to");
    // The browser may write the zeros as 0px.
    const clip = (element: HTMLElement) => element.style.clipPath.replaceAll("0px", "0");
    expect(clip(from)).toBe(still);
    expect(clip(front!)).toBe(turning);
    expect(clip(back!)).toBe(still);
    expect(clip(to)).toBe("");
    expect(back!.style.transform).toBe("rotateY(180deg)");
    expect([to, from, leaf].map((element) => element.style.zIndex)).toEqual(["0", "1", "2"]);
    expect(leaf.style.perspective).toBe("2200px");

    expect(gsap.getProperty(page, "rotationY")).toBe(0);
    playing()[0]!.progress(0.5);
    expect(gsap.getProperty(page, "rotationY")).toBeCloseTo(angle / 2);
  });

  it("draws copies that only the eye meets", () => {
    const { start, leaf } = turn();
    start();

    expect(leaf.querySelectorAll("section")).toHaveLength(2);
    expect(leaf.querySelectorAll("[id]")).toHaveLength(0);
    for (const copy of leaf.querySelectorAll("section")) {
      expect(copy.closest("[aria-hidden=true]")).not.toBeNull();
      expect(copy.closest("[inert]")).not.toBeNull();
      expect(part(copy, "[data-picture]").style.transform).toBe(DRIFT);
    }
    expect(document.querySelectorAll("#from, #from-words, #to, #to-words")).toHaveLength(4);
  });

  it("leaves the stars of a tap out of the copies", () => {
    const { start, from, leaf } = turn();
    burstStars(part(from, "[data-picture]"), { x: 0.5, y: 0.5 });
    start();

    expect(leaf.querySelectorAll("section")).toHaveLength(2);
    expect(leaf.querySelectorAll("svg")).toHaveLength(0);
    expect(from.querySelectorAll("svg")).toHaveLength(8);
  });

  it("shows a picture in the copy once it loads, and not before or when it fails", () => {
    const { start, from, to, leaf } = turn();
    for (const image of [part(from, "img"), part(to, "img")]) image.className = "opacity-0";
    start();
    const [loads, fails] = [...leaf.querySelectorAll("img")];
    expect(loads!.style.opacity).toBe("");

    loads!.dispatchEvent(new Event("load"));
    fails!.dispatchEvent(new Event("error"));

    expect(loads!.style.opacity).toBe("1");
    expect(fails!.style.opacity).toBe("");
  });

  it("keeps the words where they were scrolled to", () => {
    const { start, from, leaf } = turn();
    part(from, "[data-scrolls]").scrollTop = 120;
    start();

    const [front, back] = [...leaf.querySelectorAll("[data-scrolls]")];
    expect(front!.scrollTop).toBe(120);
    expect(back!.scrollTop).toBe(0);
  });
});

describe("the drift", () => {
  it("starts from the whole picture and never passes 7%", () => {
    const picture = add();
    startDrift(picture, 1);
    const drift = gsap.getTweensOf(picture)[0]!;
    const scaleAt = (seconds: number) => {
      drift.totalTime(seconds);
      return Number(gsap.getProperty(picture, "scale"));
    };

    expect(scaleAt(0)).toBe(1);
    expect(scaleAt(10)).toBeGreaterThan(1);
    expect(scaleAt(10)).toBeLessThan(1.07);
    expect(scaleAt(20)).toBeCloseTo(1.07);
    expect(scaleAt(20)).toBeLessThanOrEqual(1.07);
    expect(scaleAt(30)).toBeCloseTo(scaleAt(10));
    expect(scaleAt(40)).toBeCloseTo(1);
  });

  it("goes toward a different side on each of four pages", () => {
    const sides = [1, 2, 3, 4, 5].map((pageNumber) => {
      const picture = add();
      startDrift(picture, pageNumber);
      return picture.style.transformOrigin;
    });

    expect(new Set(sides.slice(0, 4)).size).toBe(4);
    expect(sides).not.toContain("");
    expect(sides[4]).toBe(sides[0]);
  });

  it("stops where it is", () => {
    const picture = add();
    const stop = startDrift(picture, 1);
    gsap.getTweensOf(picture)[0]!.totalTime(10);
    const { transform } = picture.style;
    stop();

    expect(transform).toContain("scale");
    expect(picture.style.transform).toBe(transform);
    expect(playing()).toHaveLength(0);
  });
});

describe("the pulse", () => {
  it("grows a little and back, until it is stopped", () => {
    const button = add("button");
    const stop = startPulse(button);
    const pulse = gsap.getTweensOf(button)[0]!;
    pulse.totalTime(pulse.duration());
    expect(gsap.getProperty(button, "scale")).toBeCloseTo(1.05);
    expect(pulse.repeat()).toBe(-1);

    stop();
    expect(button.style.transform).toBe("");
    expect(playing()).toHaveLength(0);
  });
});

describe("the bounce", () => {
  it("takes 0.35 seconds and leaves nothing behind", () => {
    const frame = add();
    bounce(frame);
    expect(playing()[0]!.duration()).toBeCloseTo(0.35);
    playing()[0]!.progress(0.4);
    expect(gsap.getProperty(frame, "scale")).toBeGreaterThan(1);

    letItEnd();
    expect(frame.style.transform).toBe("");
  });

  it("can be asked for again before it ends", () => {
    const frame = add();
    bounce(frame);
    playing()[0]!.progress(0.4);
    const midway = Number(gsap.getProperty(frame, "scale"));
    bounce(frame);

    // One bounce, carrying on from where the first one was.
    expect(playing()).toHaveLength(1);
    playing()[0]!.progress(0.001);
    expect(gsap.getProperty(frame, "scale")).toBeCloseTo(midway, 1);
    expect(gsap.getProperty(frame, "scale")).toBeGreaterThan(1);

    letItEnd();
    expect(frame.style.transform).toBe("");
  });
});

describe("the stars", () => {
  it("burst from the point given, and go", () => {
    const holder = add();
    burstStars(holder, { x: 0.15, y: 0.71 });
    const stars = [...holder.querySelectorAll("svg")];

    expect(stars).toHaveLength(8);
    for (const star of stars) {
      expect(star.style.left).toBe("15%");
      expect(star.style.top).toBe("71%");
      expect(star).toHaveAttribute("aria-hidden", "true");
      expect(star).toHaveClass("text-swi-accent");
    }
    expect(playing()[0]!.duration()).toBeCloseTo(0.8);
    playing()[0]!.progress(0.5);
    expect(new Set(stars.map((star) => star.style.transform)).size).toBe(8);

    letItEnd();
    expect(holder.childElementCount).toBe(0);
  });

  it("stay bright while they fly, and fade only at the end", () => {
    const holder = add();
    burstStars(holder, { x: 0.5, y: 0.5 });
    const star = holder.querySelector("svg")!;
    const at = (seconds: number) => playing().forEach((animation) => animation.totalTime(Math.max(0, seconds - animation.delay())));

    at(0.4);
    expect(Number(gsap.getProperty(star, "x"))).toBeGreaterThan(40);
    expect(Number(gsap.getProperty(star, "opacity"))).toBe(1);
    at(0.75);
    expect(Number(gsap.getProperty(star, "opacity"))).toBeLessThan(0.5);
  });

  it("a second burst does not cut the first short", () => {
    const holder = add();
    burstStars(holder, { x: 0.5, y: 0.5 });
    burstStars(holder, { x: 0.2, y: 0.2 });
    expect(holder.childElementCount).toBe(16);

    letItEnd();
    expect(holder.childElementCount).toBe(0);
  });
});

describe("the fade in", () => {
  it("starts unseen and leaves nothing behind", () => {
    const image = add("img");
    fadeIn(image);
    expect(image.style.opacity).toBe("0");

    letItEnd();
    expect(image.style.opacity).toBe("");
  });
});

describe("stopping everything", () => {
  it("stops what moves inside an element, and nothing outside it", () => {
    const [inside, outside] = [add(), add()];
    const image = document.createElement("img");
    inside.append(image);
    bounce(image);
    burstStars(inside, { x: 0.5, y: 0.5 });
    fadeIn(outside);
    stopMovement(inside);

    expect(playing()).toHaveLength(1);
    expect(gsap.getTweensOf(outside)).toHaveLength(1);
  });
});
