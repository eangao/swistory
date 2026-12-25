/** @vitest-environment jsdom */
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { gsap } from "../lib/gsap";
import { READ_AGAIN_AFTER_MS } from "./bars";
import * as chime from "./chime";
import { ReadMode, type ReadModeProps } from "./read-mode";
import type { ReadBook } from "./read-book";
import { honesty, shepherd } from "./test-books";
import { stubAudio, type FakeAudio } from "./test-sound";
import { WAIT_BEFORE_TURN_MS } from "./use-reading";

let theShepherd: ReadBook;
let made: FakeAudio[];
const ring = vi.fn();
const disposeChime = vi.fn();

function device({ reducedMotion = true, landscape = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("reduced-motion") ? reducedMotion : query.includes("landscape") && landscape,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeAll(async () => {
  theShepherd = await shepherd();
});

beforeEach(() => {
  vi.spyOn(console, "error");
  vi.spyOn(console, "warn");
  vi.spyOn(chime, "createChime").mockReturnValue({ ring, dispose: disposeChime });
  device();
  ({ made } = stubAudio());
});

afterEach(() => {
  cleanup();
  expect(console.error).not.toHaveBeenCalled();
  expect(console.warn).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

type Options = Partial<Omit<ReadModeProps, "settings">> & Partial<ReadModeProps["settings"]>;

const readMode = ({ movement = true, tapSounds = true, autoPageTurn = false, ...props }: Options = {}) => (
  <ReadMode book={theShepherd} backHref="/books" settings={{ movement, tapSounds, autoPageTurn }} {...props} />
);
const open = (options?: Options) => render(readMode(options));

const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const place = () => screen.getByRole("status").textContent;
const url = (page: number) => theShepherd.pages[page - 1]!.narration!.url;
const words = (page: number) => theShepherd.pages[page - 1]!.text;
const lit = () => document.querySelector("[data-lit]")?.textContent ?? null;
const calls = () => button("Next").hasAttribute("data-calls");

/** The one element the book is heard from. */
function voice(): FakeAudio {
  const played = made.filter((audio) => audio.play.mock.calls.length > 0);
  expect(played).toHaveLength(1);
  return played[0]!;
}

/** Page 1, with its voice sounding. */
async function listen(options?: Options) {
  const shown = open(options);
  await press("Read to me");
  const audio = voice();
  act(() => audio.sound());
  return { ...shown, audio };
}

/** Page 1, in silence. */
async function look(options?: Options) {
  const shown = open(options);
  await press("I will read it myself");
  return shown;
}

/** The time that Read again waits before it takes a press. */
function letReadAgainWake() {
  const now = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => now() + READ_AGAIN_AFTER_MS);
}

function hideWindow() {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
}

describe("reading from the cover to the end", () => {
  it("goes page by page with Next, and back to the cover with Read again", async () => {
    await look();

    for (const page of [1, 2, 3, 4, 5, 6]) {
      expect(place()).toBe(`Page ${page} of 6`);
      expect(screen.getByText(`${page} of 6`)).toBeInTheDocument();
      expect(document.querySelector("[data-scrolls] p")).toHaveTextContent(words(page));
      await press("Next");
    }

    expect(place()).toBe("The End");
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    letReadAgainWake();
    await press("Read again");
    expect(place()).toBe("The cover");
    expect(button("I will read it myself")).toBeInTheDocument();
  });

  it("stays at the end when Next is pressed once more than there are pages", async () => {
    await look({ moreBooksHref: "/more" });
    for (let page = 1; page <= 6; page++) await press("Next");
    await press("Read again");

    expect(place()).toBe("The End");
  });

  it("goes back, from the end to the cover", async () => {
    await look();
    for (let page = 1; page <= 6; page++) await press("Next");

    for (const page of [6, 5, 4, 3, 2, 1]) {
      await press("Back");
      expect(place()).toBe(`Page ${page} of 6`);
    }
    await press("Back");
    expect(place()).toBe("The cover");
  });

  it("gives the end its verse and its way to more books", async () => {
    const book = await honesty();
    open({ book, moreBooksHref: "/more", closingVerseText: "The words of the verse." });
    await press("Read the book");
    for (let page = 1; page <= book.pages.length; page++) await press("Next");

    expect(screen.getByText("The words of the verse.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "More books" })).toHaveAttribute("href", "/more");
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/books");
    expect(made.every((audio) => audio.play.mock.calls.length === 0)).toBe(true);
  });

  it("fetches the next page's picture and voice ahead", async () => {
    const pictures: string[] = [];
    vi.stubGlobal(
      "Image",
      class {
        set src(address: string) {
          pictures.push(address);
        }
      },
    );
    await look();

    expect(pictures).toEqual([theShepherd.pages[0]!.picture.url, theShepherd.pages[1]!.picture.url]);
    const ahead = made.filter((audio) => audio.src !== "");
    expect(ahead.map((audio) => audio.src)).toEqual([url(1), url(2)]);
    for (const audio of ahead) {
      expect(audio.preload).toBe("auto");
      expect(audio.play).not.toHaveBeenCalled();
    }
  });

  it("stops fetching a voice when Read mode goes, but not when the page turns", async () => {
    const { unmount } = await look();
    const ahead = made.find((audio) => audio.src === url(2))!;
    await press("Next");
    expect(ahead.src).toBe(url(2));

    const last = made.find((audio) => audio.src === url(3))!;
    expect(last.load).not.toHaveBeenCalled();
    unmount();
    expect(last.src).toBe("");
    expect(last.load).toHaveBeenCalledTimes(1);
  });
});

describe("Read to me", () => {
  it("starts the one sound element inside the press, then reads page after page on it", async () => {
    open();
    const inThePress = vi.fn(() => {
      const [played] = voice().play.mock.invocationCallOrder;
      expect(voice().play).toHaveBeenCalledTimes(1);
      expect(voice().pause.mock.invocationCallOrder.at(-1)).toBeGreaterThan(played!);
    });
    window.addEventListener("click", inThePress, { once: true });
    await press("Read to me");
    expect(inThePress).toHaveReturned();

    const audio = voice();
    expect(place()).toBe("Page 1 of 6");
    expect(audio.src).toBe(url(1));
    expect(audio.paused).toBe(false);
    expect(button("Pause")).toBeInTheDocument();
    expect(calls()).toBe(false);

    act(() => audio.end());
    expect(calls()).toBe(true);
    expect(button("Read to me")).toBeInTheDocument();

    await press("Next");
    expect(place()).toBe("Page 2 of 6");
    expect(voice()).toBe(audio);
    expect(audio.src).toBe(url(2));
    expect(audio.paused).toBe(false);
  });

  it("is not started by I will read it myself", async () => {
    await look();
    await press("Next");

    expect(made.every((audio) => audio.play.mock.calls.length === 0)).toBe(true);
  });

  it("can be started on a page", async () => {
    await look();
    await press("Next");
    await press("Read to me");

    expect(voice().src).toBe(url(2));
    expect(voice().paused).toBe(false);
  });

  it("unlocks the sound with a later page's voice when page 1 has none, and has no button there", async () => {
    const [first, ...rest] = theShepherd.pages;
    open({ book: { ...theShepherd, pages: [{ ...first!, narration: null }, ...rest] } });
    await press("Read to me");

    const audio = voice();
    expect(audio.paused).toBe(true);
    expect(screen.queryByRole("button", { name: /Read to me|Pause/ })).toBeNull();

    await press("Next");
    expect(voice()).toBe(audio);
    expect(audio.src).toBe(url(2));
    expect(audio.paused).toBe(false);
  });

  it("stops the old voice at once when the page turns, and stays off after Pause", async () => {
    const { audio } = await listen();
    await press("Pause");
    expect(audio.paused).toBe(true);

    await press("Next");
    expect(audio.paused).toBe(true);
    expect(button("Read to me")).toBeInTheDocument();
  });

  it("stays silent on a new page when the device starts the sound by itself", async () => {
    const { audio } = await listen();
    await press("Pause");
    await press("Next");
    await act(async () => audio.playFromOutside());

    expect(audio.paused).toBe(true);
    expect(button("Read to me")).toBeInTheDocument();
  });

  it("plays page 1 once in StrictMode", async () => {
    render(<StrictMode>{readMode()}</StrictMode>);
    await press("Read to me");

    expect(voice().src).toBe(url(1));
    // Once to unlock it, once to read.
    expect(voice().play).toHaveBeenCalledTimes(2);
    expect(voice().paused).toBe(false);
  });

  it("pauses when the window is hidden, and carries on from the same place", async () => {
    const { audio } = await listen();
    audio.currentTime = 2.5;
    hideWindow();
    expect(audio.paused).toBe(true);

    await press("Read to me");
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(2.5);
    expect(button("Pause")).toBeInTheDocument();
  });

  it("says Read to me when the device stops the voice, and carries on from there", async () => {
    const { audio } = await listen();
    audio.currentTime = 1.5;
    await act(async () => audio.pause());
    expect(button("Read to me")).toBeInTheDocument();
    expect(calls()).toBe(false);

    await press("Read to me");
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(1.5);
  });

  it("acts on a sound that fails as on one that ended, and says nothing of it", async () => {
    const { audio, container } = await listen({ autoPageTurn: true });
    const before = container.textContent;
    act(() => audio.breakDown());

    expect(container.textContent).toBe(before!.replace("Pause", "Read to me"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(calls()).toBe(true);

    await press("Read to me");
    expect(audio.paused).toBe(false);
    expect(audio.error).toBeNull();
    expect(button("Pause")).toBeInTheDocument();
  });

  it("goes off when the browser refuses to play", async () => {
    open();
    const refuse = () => Promise.reject(new DOMException("a press is needed", "NotAllowedError"));
    for (const audio of made) audio.play.mockImplementation(refuse);
    await press("Read to me");
    expect(button("Read to me")).toBeInTheDocument();
    expect(calls()).toBe(true);

    const audio = voice();
    audio.play.mockClear();
    await press("Next");
    expect(audio.play).not.toHaveBeenCalled();
  });
});

describe("the page turning by itself", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  function listenWithFireEvent() {
    open({ autoPageTurn: true });
    fireEvent.click(button("Read to me"));
    const audio = voice();
    act(() => audio.sound());
    return audio;
  }
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it("waits after the voice, then reads the next page", () => {
    const audio = listenWithFireEvent();
    act(() => audio.end());
    expect(button("Pause")).toBeInTheDocument();

    wait(WAIT_BEFORE_TURN_MS - 1);
    expect(place()).toBe("Page 1 of 6");
    wait(1);
    expect(place()).toBe("Page 2 of 6");
    expect(audio.src).toBe(url(2));
    expect(audio.paused).toBe(false);
  });

  it.each([
    ["Pause", () => fireEvent.click(button("Pause"))],
    ["the window being hidden", hideWindow],
  ])("is called off by %s", (_, stop) => {
    const audio = listenWithFireEvent();
    act(() => audio.end());
    stop();
    wait(WAIT_BEFORE_TURN_MS * 4);

    expect(place()).toBe("Page 1 of 6");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not turn a second time when Next was pressed in the wait", () => {
    const audio = listenWithFireEvent();
    act(() => audio.end());
    wait(1000);
    fireEvent.click(button("Next"));
    act(() => audio.sound());
    wait(WAIT_BEFORE_TURN_MS * 4);

    expect(place()).toBe("Page 2 of 6");
  });
});

describe("the lit word", () => {
  it("follows the sound's own clock, stays through a pause, and goes at the end", async () => {
    const { audio } = await listen();
    audio.currentTime = 0.5;
    await waitFor(() => expect(lit()).toBe("told"));
    audio.currentTime = 1;
    await waitFor(() => expect(lit()).toBe("story."));

    await press("Pause");
    expect(lit()).toBe("story.");
    await press("Read to me");
    expect(lit()).toBe("story.");

    act(() => audio.end());
    expect(lit()).toBeNull();
  });

  it("does not start a page on the last word of the one before", async () => {
    const { audio } = await listen();
    audio.currentTime = 1;
    await waitFor(() => expect(lit()).toBe("story."));
    const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    await press("Next");

    expect(voice().src).toBe(url(2));
    expect(frames).toHaveBeenCalled();
    expect(lit()).toBeNull();
  });

  it("is not there when the timings do not match the words, but the voice plays", async () => {
    const [first, ...rest] = theShepherd.pages;
    const { url: address, words: timings } = first!.narration!;
    const page = { ...first!, narration: { url: address, words: timings.slice(1) } };
    const { audio } = await listen({ book: { ...theShepherd, pages: [page, ...rest] } });
    audio.currentTime = 1;
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));

    expect(audio.paused).toBe(false);
    expect(lit()).toBeNull();
  });
});

describe("Enter held down", () => {
  it("presses a button once", async () => {
    await look();
    button("Next").focus();
    await userEvent.keyboard("{Enter>8/}");
    expect(place()).toBe("Page 2 of 6");

    await userEvent.keyboard("{Enter}");
    expect(place()).toBe("Page 3 of 6");
  });

  it("is left alone outside Read mode", async () => {
    const pressed = vi.fn();
    render(
      <>
        <button type="button" onClick={pressed}>
          Outside
        </button>
        {readMode()}
      </>,
    );
    button("Outside").focus();
    await userEvent.keyboard("{Enter>3/}");

    expect(pressed).toHaveBeenCalledTimes(3);
  });
});

describe("the arrow keys", () => {
  it("turn the page", async () => {
    await look();
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(place()).toBe("Page 2 of 6");
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(place()).toBe("Page 1 of 6");
  });

  it("do nothing with another key, held down, or in a field", async () => {
    await look();
    for (const how of ["altKey", "ctrlKey", "metaKey", "shiftKey", "repeat"]) {
      fireEvent.keyDown(document.body, { key: "ArrowRight", [how]: true });
    }
    const field = document.createElement("input");
    document.body.append(field);
    fireEvent.keyDown(field, { key: "ArrowRight" });
    field.remove();

    expect(place()).toBe("Page 1 of 6");
  });

  it("do nothing on the cover", () => {
    open();
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });

    expect(place()).toBe("The cover");
  });
});

describe("a swipe", () => {
  const finger = { pointerId: 1, isPrimary: true, pointerType: "touch" };
  const text = () => document.querySelector("[data-scrolls] p")!;

  function swipe(across: number, { down = 0, on = text(), ...how }: { down?: number; on?: Element; pointerType?: string } = {}) {
    const pointer = { ...finger, ...how };
    fireEvent.pointerDown(on, { ...pointer, clientX: 300, clientY: 200 });
    fireEvent.pointerUp(on, { ...pointer, clientX: 300 + across, clientY: 200 + down });
  }

  it.each(["touch", "pen"])("to the left turns the page, to the right goes back (%s)", async (pointerType) => {
    await look();
    swipe(-60, { pointerType });
    expect(place()).toBe("Page 2 of 6");
    swipe(60, { pointerType });
    expect(place()).toBe("Page 1 of 6");
  });

  it("does not turn when it is short, when it scrolls, or when it is a mouse", async () => {
    await look();
    swipe(-40);
    swipe(-60, { down: 80 });
    swipe(-60, { down: -80 });
    swipe(-200, { pointerType: "mouse" });

    expect(place()).toBe("Page 1 of 6");
  });

  it("is dropped by a second finger, on the page or beside it, and by the browser", async () => {
    await look();
    const second = { pointerId: 2, isPrimary: false, pointerType: "touch" };
    for (const on of [text(), button("Next")]) {
      fireEvent.pointerDown(text(), { ...finger, clientX: 300, clientY: 200 });
      fireEvent.pointerDown(on, { ...second, clientX: 100, clientY: 200 });
      fireEvent.pointerUp(text(), { ...finger, clientX: 200, clientY: 200 });
      fireEvent.pointerUp(on, { ...second, clientX: 200, clientY: 200 });
    }
    fireEvent.pointerDown(text(), { ...finger, clientX: 300, clientY: 200 });
    fireEvent.pointerCancel(text(), finger);
    fireEvent.pointerUp(text(), { ...finger, clientX: 200, clientY: 200 });
    expect(place()).toBe("Page 1 of 6");

    swipe(-60);
    expect(place()).toBe("Page 2 of 6");
  });

  it("goes on when the word under the finger is lit in the middle of it", async () => {
    const { audio } = await listen();
    fireEvent.pointerDown(text(), { ...finger, clientX: 300, clientY: 200 });
    audio.currentTime = 1;
    await waitFor(() => expect(lit()).toBe("story."));
    fireEvent.pointerUp(text(), { ...finger, clientX: 200, clientY: 200 });

    expect(place()).toBe("Page 2 of 6");
  });

  it("does nothing on the cover or on the buttons", async () => {
    open();
    swipe(-60, { on: button("Read to me") });
    expect(place()).toBe("The cover");

    await press("I will read it myself");
    swipe(-60, { on: button("Read to me") });
    expect(place()).toBe("Page 1 of 6");
  });

  it("that starts on the picture is not a tap, though a click follows", async () => {
    await look();
    const target = document.querySelector("button[aria-hidden]")!;
    swipe(60, { down: 80, on: target });
    fireEvent.click(target);
    expect(ring).toHaveBeenCalledTimes(1);

    swipe(-60, { on: target });
    fireEvent.click(document.querySelector("button[aria-hidden]")!);
    expect(ring).toHaveBeenCalledTimes(1);

    // The next press is a tap again.
    const click = createEvent.click(document.querySelector("button[aria-hidden]")!);
    Object.defineProperty(click, "timeStamp", { value: click.timeStamp + 1000 });
    fireEvent(document.querySelector("button[aria-hidden]")!, click);
    expect(ring).toHaveBeenCalledTimes(2);
  });
});

describe("a tap on the picture", () => {
  it("right after a swipe is still a tap", async () => {
    await look();
    const finger = { pointerId: 1, isPrimary: true, clientY: 200 };
    for (const pointerType of ["touch", "mouse"]) {
      const target = document.querySelector("button[aria-hidden]")!;
      fireEvent.pointerDown(target, { ...finger, pointerType: "touch", clientX: 300 });
      fireEvent.pointerUp(target, { ...finger, pointerType: "touch", clientX: 200 });
      const next = document.querySelector("button[aria-hidden]")!;
      fireEvent.pointerDown(next, { ...finger, pointerType, clientX: 300 });
      fireEvent.pointerUp(next, { ...finger, pointerType, clientX: 300 });
      fireEvent.click(next);
    }

    expect(place()).toBe("Page 3 of 6");
    expect(ring).toHaveBeenCalledTimes(2);
  });

  it("rings, and the voice goes on", async () => {
    const { audio } = await listen();
    await press("Tap the shepherd!");

    expect(ring).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(false);
    expect(button("Pause")).toBeInTheDocument();
  });

  it("is silent without tap sounds", async () => {
    await look({ tapSounds: false });
    await press("Tap the shepherd!");

    expect(ring).not.toHaveBeenCalled();
  });

  it("leaves nothing of its sound when Read mode goes", async () => {
    const { unmount } = await look();
    unmount();

    expect(disposeChime).toHaveBeenCalledTimes(1);
  });
});

describe("the focus", () => {
  it("is left alone when the book opens", () => {
    open();
    expect(document.body).toHaveFocus();
  });

  it("goes to the page when the cover's button goes, and to the end when Next goes", async () => {
    open();
    await press("Read to me");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toHaveTextContent(words(1));

    await press("Next");
    expect(button("Next")).toHaveFocus();
    for (let page = 2; page <= 6; page++) await press("Next");

    expect(place()).toBe("The End");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toHaveTextContent("The End");

    letReadAgainWake();
    await press("Read again");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toHaveTextContent(theShepherd.title);
  });
});

it("reads, turns, and answers a tap when the picture fails", async () => {
  const { audio } = await listen();
  fireEvent.error(screen.getByRole("img"));

  expect(audio.paused).toBe(false);
  await press("Tap the shepherd!");
  expect(ring).toHaveBeenCalledTimes(1);
  await press("Next");
  expect(place()).toBe("Page 2 of 6");
});

it("makes no GSAP call with reduced motion, from cover to end", async () => {
  const spies = (["timeline", "to", "from", "fromTo", "set", "killTweensOf", "getTweensOf"] as const).map((name) => vi.spyOn(gsap, name));
  const { audio, unmount } = await listen();
  fireEvent.load(screen.getByRole("img"));
  for (let page = 1; page <= 6; page++) {
    await userEvent.click(screen.getByRole("button", { name: /^Tap / }));
    act(() => audio.end());
    await press("Next");
  }
  expect(place()).toBe("The End");
  letReadAgainWake();
  await press("Read again");
  expect(place()).toBe("The cover");
  unmount();

  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

describe("with motion", () => {
  const playing = () => gsap.globalTimeline.getChildren();
  /** The sheets React draws, without the copies the fold makes of them. */
  const sheets = () => [...document.querySelectorAll<HTMLElement>("[data-place]")].filter((sheet) => !sheet.closest("[aria-hidden]"));
  const resize = () => fireEvent(window, new Event("resize"));
  const moving = () => document.querySelector<HTMLElement>("button[aria-hidden]")!.parentElement!;

  // The clock all but stands still, so a slow machine cannot move or end a turn before the test looks.
  beforeEach(() => {
    device({ reducedMotion: false });
    gsap.globalTimeline.timeScale(1e-7);
  });
  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
  });

  it("draws both sheets while a turn plays, the arriving one last, the leaving one inert", async () => {
    await look();
    resize();
    await press("Next");

    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["1", "2"]);
    expect(sheets().map((sheet) => sheet.hasAttribute("inert"))).toEqual([true, false]);
    expect(place()).toBe("Page 2 of 6");

    await press("Next");
    expect(place()).toBe("Page 2 of 6");

    resize();
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["2"]);
    expect(place()).toBe("Page 2 of 6");

    await press("Back");
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["2", "1"]);
    expect(sheets()[0]).toHaveAttribute("inert");
  });

  it("turns and reads in StrictMode", async () => {
    render(<StrictMode>{readMode()}</StrictMode>);
    await press("Read to me");
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["0", "1"]);
    resize();
    expect(voice().src).toBe(url(1));

    await press("Next");
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["1", "2"]);
    act(() => gsap.globalTimeline.getChildren(false, false, true).forEach((turn) => turn.progress(1)));

    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["2"]);
    expect(sheets()[0]!.getAttribute("style") ?? "").toBe("");
    expect(voice().src).toBe(url(2));
    expect(voice().paused).toBe(false);
    expect(gsap.getTweensOf(moving())).toHaveLength(1);
  });

  it("ends the turn by itself, and leaves nothing on the sheet", async () => {
    await look();
    resize();
    await press("Next");
    act(() => gsap.globalTimeline.getChildren(false, false, true).forEach((turn) => turn.progress(1)));

    expect(sheets()).toHaveLength(1);
    expect(sheets()[0]!.getAttribute("style") ?? "").toBe("");
  });

  it("fades between the cover and the book, the one left inert", async () => {
    await look();
    const [cover, page] = sheets();
    expect(cover).toHaveAttribute("inert");
    expect(cover!.style.opacity).toBe("1");
    expect(page!.parentElement!.parentElement!.style.opacity).toBe("0");
    resize();
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["1"]);

    await press("Back");
    expect(sheets().map((sheet) => sheet.dataset.place)).toEqual(["1", "0"]);
    expect(sheets()[0]!.closest("[inert]")).not.toBeNull();
    // The page being left keeps its count while it fades.
    expect(screen.getByText("1 of 6")).toBeInTheDocument();
    expect(within(sheets()[1]!).getByText("I will read it myself")).toBeInTheDocument();
  });

  it("starts the voice when the turn is done, and not after Pause in the turn", async () => {
    open();
    await press("Read to me");
    const audio = voice();
    expect(audio.paused).toBe(true);
    resize();
    expect(audio.paused).toBe(false);

    await press("Next");
    expect(audio.paused).toBe(true);
    await press("Pause");
    resize();
    expect(place()).toBe("Page 2 of 6");
    expect(audio.paused).toBe(true);
    expect(button("Read to me")).toBeInTheDocument();
  });

  it("drifts the picture once the turn is done, and stops it when the next one starts", async () => {
    await look();
    expect(gsap.getTweensOf(moving())).toHaveLength(0);
    resize();
    const picture = moving();
    expect(gsap.getTweensOf(picture)).toHaveLength(1);

    await press("Next");
    expect(gsap.getTweensOf(picture)).toHaveLength(0);
  });

  it("does not drift the picture when movement is off, but still turns", async () => {
    await look({ movement: false });
    resize();
    expect(gsap.getTweensOf(moving())).toHaveLength(0);

    await press("Next");
    expect(sheets()).toHaveLength(2);
  });

  it("leaves nothing playing when it goes in the middle of a turn", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { unmount } = open();
    fireEvent.click(button("Read to me"));
    resize();
    const audio = voice();
    expect(audio.paused).toBe(false);
    fireEvent.click(button("Tap the shepherd!"));
    fireEvent.click(button("Next"));
    expect(playing().length).toBeGreaterThan(0);
    unmount();

    expect(audio.paused).toBe(true);
    expect(playing()).toHaveLength(0);
    // jsdom's own, for the focus that moved.
    vi.advanceTimersByTime(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves nothing playing when it goes while a voice sounds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { unmount } = open();
    fireEvent.click(button("Read to me"));
    resize();
    fireEvent.click(button("Tap the shepherd!"));
    const audio = voice();
    unmount();

    expect(audio.paused).toBe(true);
    expect(playing()).toHaveLength(0);
    // jsdom's own, for the focus that moved.
    vi.advanceTimersByTime(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
