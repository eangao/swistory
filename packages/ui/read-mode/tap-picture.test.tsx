/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { PageControls } from "./bars";
import * as movement from "./movement";
import { PictureFrame } from "./picture-frame";
import type { ReadPage } from "./read-book";
import { TapPicture } from "./tap-picture";
import { shepherd } from "./test-books";

let withSpot: ReadPage;
let withNoSpot: ReadPage;

beforeAll(async () => {
  const { pages } = await shepherd();
  withNoSpot = pages[0]!;
  withSpot = pages[2]!;
});

/** The device's reduced motion setting, and a way to change it. */
function device(reducedMotion: boolean) {
  const listeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query === "(prefers-reduced-motion: reduce)" && reducedMotion,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    listeners,
    setReducedMotion(next: boolean) {
      reducedMotion = next;
      act(() => listeners.forEach((listener) => listener()));
    },
  };
}

function spyOnMovement() {
  const stopDrift = vi.fn();
  const stopPulse = vi.fn();
  return {
    stopDrift,
    stopPulse,
    startDrift: vi.spyOn(movement, "startDrift").mockReturnValue(stopDrift),
    startPulse: vi.spyOn(movement, "startPulse").mockReturnValue(stopPulse),
    bounce: vi.spyOn(movement, "bounce").mockReturnValue(),
    burstStars: vi.spyOn(movement, "burstStars").mockReturnValue(),
    fadeIn: vi.spyOn(movement, "fadeIn").mockReturnValue(),
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The place on the picture that a finger can tap. */
const target = (container: HTMLElement) => container.querySelector<HTMLElement>("button[aria-hidden]")!;
const labelButton = () => screen.getByRole("button", { name: /^Tap .+!$/ });

function showPicture(page: ReadPage, drifting = false) {
  const onTap = vi.fn();
  const element = (drifts: boolean) => <TapPicture page={page} drifting={drifts} onTap={onTap} />;
  const { container, rerender, unmount } = render(element(drifting));
  const image = screen.getByRole("img");
  return { container, image, moving: target(container).parentElement!, onTap, unmount, setDrifting: (on: boolean) => rerender(element(on)) };
}

describe("the tap", () => {
  beforeEach(() => {
    device(true);
  });

  it("with a spot, answers on the spot and nowhere else on the picture", async () => {
    const { container, image, onTap } = showPicture(withSpot);

    await userEvent.click(image);
    expect(onTap).not.toHaveBeenCalled();

    await userEvent.click(target(container));
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("puts the spot where it is in the picture, twice its radius wide", () => {
    const { container } = showPicture(withSpot);

    expect(target(container)).toHaveStyle({ left: "15%", top: "71%", width: "18%" });
  });

  it("with no spot, answers anywhere on the picture", async () => {
    const { container, onTap } = showPicture(withNoSpot);
    expect(target(container)).toHaveClass("inset-0");

    await userEvent.click(target(container));

    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it.each(["with a spot", "with none"])("answers on the label, %s", async (which) => {
    const { onTap } = showPicture(which === "with a spot" ? withSpot : withNoSpot);

    await userEvent.click(labelButton());

    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it("cuts a long label to two lines when beside, and still names it in full", () => {
    const label = "Nebuchadnezzar's extraordinarily-magnificent golden-and-silver statue-of-himself";
    showPicture({ ...withSpot, tap: { ...withSpot.tap, label } });

    expect(screen.getByRole("button", { name: `Tap ${label}!` })).toBe(labelButton());
    expect(screen.getByText(`Tap ${label}!`)).toHaveClass("landscape:line-clamp-2");
  });

  it("still answers when the picture failed", async () => {
    const { container, image, onTap } = showPicture(withSpot);
    fireEvent.error(image);

    await userEvent.click(target(container));
    await userEvent.click(labelButton());

    expect(onTap).toHaveBeenCalledTimes(2);
  });

  it("gives the keyboard the label alone, and a tap on the picture leaves the focus where it was", async () => {
    const { container } = showPicture(withSpot);

    await userEvent.tab();
    expect(labelButton()).toHaveFocus();

    await userEvent.click(target(container));
    expect(labelButton()).toHaveFocus();
  });
});

describe("with motion on", () => {
  it("bounces the frame, with stars from the middle of the spot", async () => {
    device(false);
    const { bounce, burstStars } = spyOnMovement();
    const { container, moving } = showPicture(withSpot);

    await userEvent.click(target(container));

    expect(bounce).toHaveBeenCalledExactlyOnceWith(moving.parentElement);
    expect(burstStars).toHaveBeenCalledExactlyOnceWith(moving, { x: 0.15, y: 0.71 });

    await userEvent.click(labelButton());
    expect(burstStars).toHaveBeenLastCalledWith(moving, { x: 0.15, y: 0.71 });
  });

  it("with no spot, sends the stars from where it was touched, or the middle for the label", async () => {
    device(false);
    const { burstStars } = spyOnMovement();
    const { container, moving } = showPicture(withNoSpot);
    vi.spyOn(target(container), "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 400, 300));

    fireEvent.click(target(container), { clientX: 200, clientY: 200 });
    expect(burstStars).toHaveBeenLastCalledWith(moving, { x: 0.25, y: 0.5 });

    await userEvent.click(labelButton());
    expect(burstStars).toHaveBeenLastCalledWith(moving, { x: 0.5, y: 0.5 });
  });

  it("drifts only when told to, and stops when told not to or taken away", () => {
    device(false);
    const { startDrift, stopDrift } = spyOnMovement();
    const { moving, setDrifting, unmount } = showPicture(withSpot);
    expect(startDrift).not.toHaveBeenCalled();

    setDrifting(true);
    expect(startDrift).toHaveBeenCalledExactlyOnceWith(moving, 3);
    expect(stopDrift).not.toHaveBeenCalled();

    unmount();
    expect(stopDrift).toHaveBeenCalledTimes(1);
  });

  it("a picture that stopped part way keeps its place, and does not jump back to start again", () => {
    device(false);
    const { startDrift } = spyOnMovement();
    const { moving, setDrifting } = showPicture(withSpot, true);
    moving.style.transform = "scale(1.03)";

    setDrifting(false);
    setDrifting(true);

    expect(moving.style.transform).toBe("scale(1.03)");
    expect(startDrift).toHaveBeenCalledTimes(1);
  });

  it("drifts under StrictMode, which runs every effect twice", () => {
    device(false);
    const { startDrift, stopDrift } = spyOnMovement();
    render(<TapPicture page={withSpot} drifting onTap={() => {}} />, { wrapper: StrictMode });

    expect(startDrift.mock.calls.length - stopDrift.mock.calls.length).toBe(1);
  });

  it("the drift stops, the picture whole, when the device asks for less motion, and starts again after", () => {
    const { setReducedMotion } = device(false);
    const { startDrift, stopDrift } = spyOnMovement();
    const { moving } = showPicture(withSpot, true);
    moving.style.transform = "scale(1.03)";

    setReducedMotion(true);
    expect(stopDrift).toHaveBeenCalledTimes(1);
    expect(moving.style.transform).toBe("");
    expect(startDrift).toHaveBeenCalledTimes(1);

    setReducedMotion(false);
    expect(startDrift).toHaveBeenCalledTimes(2);
  });

  it("stops listening to the device when it is taken away", () => {
    const { listeners } = device(false);
    spyOnMovement();
    const { unmount } = showPicture(withSpot, true);
    expect(listeners.size).toBeGreaterThan(0);

    unmount();

    expect(listeners.size).toBe(0);
  });

  it("Next pulses while it calls, and stops when it does not, when the device asks, or when it goes", () => {
    const { setReducedMotion } = device(false);
    const { startPulse, stopPulse } = spyOnMovement();
    const controls = (calls: boolean) => (
      <PageControls
        page={1}
        of={6}
        hasVoice
        saysPause={false}
        callsForNext={calls}
        onBack={() => {}}
        onReadToMe={() => {}}
        onPause={() => {}}
        onNext={() => {}}
      />
    );
    const { rerender, unmount } = render(controls(false));
    expect(startPulse).not.toHaveBeenCalled();

    rerender(controls(true));
    expect(startPulse).toHaveBeenCalledExactlyOnceWith(screen.getByRole("button", { name: "Next" }));

    setReducedMotion(true);
    expect(stopPulse).toHaveBeenCalledTimes(1);
    expect(startPulse).toHaveBeenCalledTimes(1);

    setReducedMotion(false);
    rerender(controls(false));
    expect(stopPulse).toHaveBeenCalledTimes(2);

    rerender(controls(true));
    unmount();
    expect(startPulse).toHaveBeenCalledTimes(3);
    expect(stopPulse).toHaveBeenCalledTimes(3);
  });

  it("fades in a picture that arrives, but not one that was already there", () => {
    device(false);
    const { fadeIn } = spyOnMovement();
    const { image } = showPicture(withSpot);
    fireEvent.load(image);
    expect(fadeIn).toHaveBeenCalledExactlyOnceWith(image);

    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1024);
    render(<PictureFrame picture={withSpot.picture} alt="Already there" />);
    // A cached picture still sends its load event.
    fireEvent.load(screen.getByRole("img", { name: "Already there" }));
    expect(fadeIn).toHaveBeenCalledTimes(1);
  });
});
