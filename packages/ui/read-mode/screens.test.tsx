/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { EndControls, PageControls, READ_AGAIN_AFTER_MS, TopBar } from "./bars";
import { CoverScreen } from "./cover-screen";
import { EndSheet } from "./end-sheet";
import { PageSheet } from "./page-sheet";
import { PageWords } from "./page-words";
import { PictureFrame } from "./picture-frame";
import type { ReadBook } from "./read-book";
import { honesty, longest, shepherd } from "./test-books";

let theShepherd: ReadBook;
let theHonesty: ReadBook;

beforeAll(async () => {
  [theShepherd, theHonesty] = await Promise.all([shepherd(), honesty()]);
});

beforeEach(() => {
  // Reduced motion, from a browser too old to say when that changes.
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query.includes("reduced-motion") }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const lit = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-lit]")].map((word) => word.textContent);

describe("CoverScreen", () => {
  function showCover(book: ReadBook) {
    const onReadToMe = vi.fn();
    const onReadMyself = vi.fn();
    const shown = render(<CoverScreen book={book} backHref="/books" onReadToMe={onReadToMe} onReadMyself={onReadMyself} />);
    return { ...shown, onReadToMe, onReadMyself };
  }

  it("shows a Bible story's title, reference, and cover, with a way home", () => {
    showCover(theShepherd);

    expect(screen.getByRole("heading", { level: 1, name: theShepherd.title })).toBeInTheDocument();
    expect(screen.getByText("A Bible story · Luke 15:3-7")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: `The cover of ${theShepherd.title}` })).toHaveAttribute(
      "src",
      theShepherd.cover.url,
    );
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/books");
  });

  it("gives each of its two buttons its own way to read", async () => {
    const { onReadToMe, onReadMyself } = showCover(theShepherd);

    await userEvent.click(screen.getByRole("button", { name: "Read to me" }));
    expect(onReadToMe).toHaveBeenCalledTimes(1);
    expect(onReadMyself).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "I will read it myself" }));
    expect(onReadToMe).toHaveBeenCalledTimes(1);
    expect(onReadMyself).toHaveBeenCalledTimes(1);
  });

  it("names a character-building story's value, and with no voice has one button", async () => {
    const { onReadToMe, onReadMyself } = showCover(theHonesty);

    expect(screen.getByText("A character-building story · Honesty")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Read the book" }));

    expect(onReadMyself).toHaveBeenCalledTimes(1);
    expect(onReadToMe).not.toHaveBeenCalled();
  });

  it("has both buttons when only a later page has a voice", () => {
    const [first, ...rest] = theShepherd.pages;
    showCover({ ...theShepherd, pages: [{ ...first!, narration: null }, ...rest] });

    expect(screen.getByRole("button", { name: "Read to me" })).toBeInTheDocument();
  });
});

describe("PageSheet", () => {
  it("shows the page's words as written, its picture, and what to tap", () => {
    const page = theShepherd.pages[2]!;
    const { container } = render(
      <PageSheet page={page} ageBand={theShepherd.ageBand} litWord={null} drifting={false} onTap={() => {}} />,
    );

    expect(container.querySelector("p")!.textContent).toBe(page.text);
    expect(screen.getByRole("img", { name: page.description })).toHaveAttribute("src", page.picture.url);
    expect(screen.getByRole("button", { name: "Tap the other sheep!" })).toBeInTheDocument();
  });
});

describe("PageWords", () => {
  const TEXT = "The shepherd told  a story.\nIt was good.";

  it("keeps every space of the text", () => {
    const { container } = render(<PageWords text={TEXT} ageBand="3-5" litWord={null} />);

    expect(container.querySelector("p")!.textContent).toBe(TEXT);
  });

  it("holds the fullest page there can be", async () => {
    const { ageBand, pages } = await longest();
    const { container } = render(<PageWords text={pages[0]!.text} ageBand={ageBand} litWord={null} />);

    expect(container.querySelector("p")!.textContent).toBe(pages[0]!.text);
  });

  it("lights the one word it is told, and none for null", () => {
    const { container, rerender } = render(<PageWords text={TEXT} ageBand="3-5" litWord={3} />);
    expect(lit(container)).toEqual(["a"]);

    rerender(<PageWords text={TEXT} ageBand="3-5" litWord={null} />);
    expect(lit(container)).toEqual([]);
  });

  it.each(["3-5", "6-8", "9-12"] as const)("keeps its line height at the size for %s", (ageBand) => {
    const { container } = render(<PageWords text={TEXT} ageBand={ageBand} litWord={null} />);

    expect(container.querySelector("p")).toHaveClass("leading-[1.45]");
  });

  it("scrolls its own box to a lit word that is out of view, and only then", () => {
    // A box 100px high; each word is a line of 30px, one under the other.
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(30);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return [...this.parentElement!.children].indexOf(this) * 30;
    });
    const { container, rerender } = render(<PageWords text={TEXT} ageBand="3-5" litWord={0} />);
    const box = container.querySelector<HTMLElement>("[data-scrolls]")!;
    const light = (litWord: number) => rerender(<PageWords text={TEXT} ageBand="3-5" litWord={litWord} />);

    light(2);
    expect(box.scrollTop).toBe(0);

    // From 180 to 210: below the box.
    light(6);
    const below = box.scrollTop;
    expect(below).toBeGreaterThanOrEqual(110);
    expect(below).toBeLessThanOrEqual(180);

    light(5);
    expect(box.scrollTop).toBe(below);

    // From 0 to 30: above it now.
    light(0);
    expect(box.scrollTop).toBeLessThanOrEqual(0);
  });
});

describe("EndSheet", () => {
  it("says where a Bible story is from and what to talk about, with no verse", () => {
    const { container } = render(<EndSheet book={theShepherd} closingVerseText="Words nobody asked for." />);

    expect(screen.getByRole("heading", { level: 2, name: "The End" })).toBeInTheDocument();
    expect(screen.getByText("This story is from the Bible: Luke 15:3-7")).toBeInTheDocument();
    expect(screen.getByText("Talk about it")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(theShepherd.questions);
    expect(screen.getByRole("img", { name: `The cover of ${theShepherd.title}` })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container).not.toHaveTextContent("Words nobody asked for.");
    expect(container).not.toHaveTextContent("(WEB)");
  });

  it("gives a character-building story its verse's reference, and never calls it a Bible story", () => {
    const { container } = render(<EndSheet book={theHonesty} />);

    expect(screen.getByText("Ephesians 4:25 (WEB)")).toBeInTheDocument();
    expect(container.querySelector("blockquote")).toBeNull();
    expect(container).not.toHaveTextContent(/from the Bible/i);
    expect(container).not.toHaveTextContent(/Bible story/i);
  });

  it("shows the verse's words when it is given them, and the other translation", () => {
    render(<EndSheet book={{ ...theHonesty, translation: "kjv" }} closingVerseText="Speak every man truth." />);

    expect(screen.getByText("Speak every man truth.")).toBeInTheDocument();
    expect(screen.getByText("Ephesians 4:25 (KJV)")).toBeInTheDocument();
  });

  it("has nothing to talk about when there are no questions", () => {
    render(<EndSheet book={{ ...theShepherd, questions: [] }} />);

    expect(screen.queryByText("Talk about it")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("lets a keyboard scroll the words", async () => {
    const { container } = render(<EndSheet book={theShepherd} />);

    await userEvent.tab();

    expect(container.querySelector("[data-scrolls]")).toHaveFocus();
  });
});

describe("TopBar", () => {
  it("has the way home, the title, and the count", () => {
    render(<TopBar title="A Lost Sheep" backHref="/books" count={{ page: 3, of: 6 }} />);

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/books");
    expect(screen.getByText("A Lost Sheep")).toBeInTheDocument();
    expect(screen.getByText("3 of 6")).toHaveTextContent("Page 3 of 6");
  });

  it("counts nothing at the end", () => {
    const { container } = render(<TopBar title="A Lost Sheep" backHref="/books" count={null} />);

    expect(container).toHaveTextContent(/^HomeA Lost Sheep$/);
  });
});

describe("PageControls", () => {
  function controls(props: Partial<ComponentProps<typeof PageControls>> = {}) {
    const handlers = { onBack: vi.fn(), onReadToMe: vi.fn(), onPause: vi.fn(), onNext: vi.fn() };
    const element = (more: typeof props = {}) => (
      <PageControls page={3} of={6} hasVoice saysPause={false} callsForNext={false} {...handlers} {...props} {...more} />
    );
    const { container, rerender } = render(element());
    return { ...handlers, container, change: (more: typeof props) => rerender(element(more)) };
  }

  it("calls the right handler for each button", async () => {
    const { onBack, onReadToMe, onPause, onNext, change } = controls();

    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Read to me" }));
    expect(onReadToMe).toHaveBeenCalledTimes(1);
    expect(onPause).not.toHaveBeenCalled();

    change({ saysPause: true });
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onReadToMe).toHaveBeenCalledTimes(1);
  });

  it("says Pause on the same button, so the focus stays on it", () => {
    const { change } = controls();
    const button = screen.getByRole("button", { name: "Read to me" });

    change({ saysPause: true });

    expect(screen.getByRole("button", { name: "Pause" })).toBe(button);
    expect(screen.queryByRole("button", { name: "Read to me" })).toBeNull();
  });

  it("offers no voice on a page without one", () => {
    controls({ hasVoice: false });

    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("has a dot for each page, which are not buttons", () => {
    const { container } = controls();
    const dots = container.querySelector<HTMLElement>("div[aria-hidden='true']")!;

    expect(dots.children).toHaveLength(6);
    expect([...dots.children].map((dot) => dot.getAttribute("data-dot"))).toEqual([
      "read",
      "read",
      "here",
      "ahead",
      "ahead",
      "ahead",
    ]);
    expect(within(dots).queryAllByRole("button", { hidden: true })).toEqual([]);
  });

  it("marks Next only when it calls for a press", () => {
    const { change } = controls();
    expect(screen.getByRole("button", { name: "Next" })).not.toHaveAttribute("data-calls");

    change({ callsForNext: true });
    expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute("data-calls");
  });
});

describe("EndControls", () => {
  it("goes back and reads again, with no More books without an address", async () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const onBack = vi.fn();
    const onReadAgain = vi.fn();
    render(<EndControls onBack={onBack} onReadAgain={onReadAgain} />);

    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    now.mockReturnValue(1000 + READ_AGAIN_AFTER_MS);
    await userEvent.click(screen.getByRole("button", { name: "Read again" }));

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onReadAgain).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("More books")).toBeNull();
  });

  it("takes no press on Read again just after it appears: it lies where Next was", async () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const onReadAgain = vi.fn();
    const { rerender } = render(<EndControls onBack={() => {}} onReadAgain={onReadAgain} />);
    const readAgain = screen.getByRole("button", { name: "Read again" });

    await userEvent.click(readAgain);
    now.mockReturnValue(1000 + READ_AGAIN_AFTER_MS - 1);
    // Drawn again, it does not start to count again.
    rerender(<EndControls onBack={() => {}} onReadAgain={onReadAgain} />);
    await userEvent.click(readAgain);
    expect(onReadAgain).not.toHaveBeenCalled();

    now.mockReturnValue(1000 + READ_AGAIN_AFTER_MS);
    await userEvent.click(readAgain);
    expect(onReadAgain).toHaveBeenCalledTimes(1);
  });

  it("has Read again last, never the link that leaves the book", () => {
    const { container } = render(<EndControls onBack={() => {}} onReadAgain={() => {}} moreBooksHref="/books" />);
    const controls = [...container.querySelectorAll("a, button")];

    expect(controls.map((control) => control.getAttribute("aria-label") ?? control.textContent)).toEqual([
      "Back",
      "More books",
      "Read again",
    ]);
    for (const control of controls) expect(control.className).not.toContain("ml-auto");
  });

  it("links to more books at the address it is given", () => {
    render(<EndControls onBack={() => {}} onReadAgain={() => {}} moreBooksHref="/books" />);

    expect(screen.getByRole("link", { name: "More books" })).toHaveAttribute("href", "/books");
  });
});

it("every big button with words keeps its line height beside its size", () => {
  const nothing = () => {};
  render(
    <>
      <CoverScreen book={theShepherd} backHref="/books" onReadToMe={nothing} onReadMyself={nothing} />
      <CoverScreen book={theHonesty} backHref="/books" onReadToMe={nothing} onReadMyself={nothing} />
      <PageControls
        page={1}
        of={6}
        hasVoice
        saysPause
        callsForNext={false}
        onBack={nothing}
        onReadToMe={nothing}
        onPause={nothing}
        onNext={nothing}
      />
      <EndControls onBack={nothing} onReadAgain={nothing} moreBooksHref="/more" />
    </>,
  );

  for (const name of ["Read to me", "I will read it myself", "Read the book", "Pause", "Next", "Read again"]) {
    expect(screen.getByRole("button", { name })).toHaveClass("leading-none");
  }
  expect(screen.getByRole("link", { name: "More books" })).toHaveClass("leading-none");
});

describe("PictureFrame", () => {
  const picture = { url: "/files/page.png", width: 1024, height: 768 };

  it("hides the picture until it has loaded", () => {
    render(<PictureFrame picture={picture} alt="A hill" />);
    const image = screen.getByRole("img", { name: "A hill" });
    expect(image).toHaveClass("opacity-0");

    fireEvent.load(image);

    expect(image).not.toHaveClass("opacity-0");
  });

  it("stays a plain frame when the picture fails", () => {
    render(<PictureFrame picture={picture} alt="A hill" />);

    fireEvent.error(screen.getByRole("img", { name: "A hill" }));

    expect(screen.getByRole("img", { name: "A hill" })).toHaveClass("opacity-0");
    expect(document.body).toHaveTextContent(/^$/);
  });

  function alreadyComplete(naturalWidth: number) {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(naturalWidth);
  }

  it("shows a picture that was there before the component, with no load event", () => {
    alreadyComplete(1024);
    render(<PictureFrame picture={picture} alt="A hill" />);

    expect(screen.getByRole("img", { name: "A hill" })).not.toHaveClass("opacity-0");
  });

  it("shows it at once, so a page turn that copies the sheet as it arrives copies a picture that shows", () => {
    alreadyComplete(1024);
    const copies: HTMLElement[] = [];
    function CopiesAtOnce() {
      const sheetRef = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        copies.push(sheetRef.current!.cloneNode(true) as HTMLElement);
      }, []);
      return (
        <div ref={sheetRef}>
          <PictureFrame picture={picture} alt="A hill" />
        </div>
      );
    }
    render(<CopiesAtOnce />);

    expect(copies).toHaveLength(1);
    expect(copies[0]!.querySelector("img")).not.toHaveClass("opacity-0");
    expect(copies[0]!.querySelector("img")!.className).toBe(screen.getByRole("img", { name: "A hill" }).className);
  });

  it("does not show one that had already failed", () => {
    alreadyComplete(0);
    render(<PictureFrame picture={picture} alt="A hill" />);

    expect(screen.getByRole("img", { name: "A hill" })).toHaveClass("opacity-0");
  });
});
