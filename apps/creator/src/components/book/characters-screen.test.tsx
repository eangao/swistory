/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import type { BookShown } from "@/lib/book-shown";
import { changeCharacters, later, readBook, resetActions, serverHas } from "@/testing/book-actions";
import { Boundary } from "@/testing/boundary";
import { BOOK_ID, bookInMaking, fileAt, shownBook } from "@/testing/shown";
import { CharactersScreen } from "./characters-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));
const redirected = vi.hoisted(() => ({ now: false }));
vi.mock("@/components/use-ask", async (original) => {
  const { useAsk } = await original<typeof import("@/components/use-ask")>();
  return {
    useAsk: () => {
      const ask = useAsk();
      return async <T,>(call: () => Promise<T>, lost: T) => {
        const answer = await ask(call, lost);
        return redirected.now ? null : answer;
      };
    },
  };
});

const BUSY = "Something is still being made for this book. Try again in a moment.";
const SAVE = "Save and redraw pictures · 3 picture credits";

const character = (number: number, name: string, description: string) => ({
  id: `00000000-0000-4000-8000-0000000000c${number}`,
  name,
  description,
  reference: fileAt(`character-${number}`),
  referenceState: "ready",
});
const SHEPHERD = character(1, "The shepherd", "A kind man with a staff.");
const SHEEP = character(2, "The little sheep", "A small white sheep.");

type Given = NonNullable<Parameters<typeof shownBook>[0]>;
const bookWith = (given: Given = {}, characters = [SHEPHERD, SHEEP]) =>
  shownBook({
    ...given,
    book: { characters: characters as unknown as BookShown["book"]["characters"], ...given.book },
  });

const open = (shown: BookShown = bookWith(), caught = vi.fn()) => {
  serverHas(shown);
  return render(
    <Boundary caught={caught}>
      <CharactersScreen initial={shown} />
    </Boundary>,
  );
};
const names = () => screen.getAllByRole("textbox", { name: "Name" });
const looks = () => screen.getAllByRole("textbox", { name: "How this character looks" });
const save = () => screen.getByRole("button", { name: /Save and redraw pictures/ });
const press = () => userEvent.click(save());
const retype = async (box: HTMLElement, text: string) => {
  await userEvent.clear(box);
  await userEvent.type(box, text);
};
/** Reads the book again, as a picture's new address does, and finds `next`. */
async function readAgain(next: BookShown) {
  serverHas(next);
  await act(async () => void fireEvent.error(screen.getAllByRole("img")[0]!));
}
const leave = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  resetActions();
  redirected.now = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the characters screen", () => {
  it("has its heading, its words, the two ways back, and a card for each character", () => {
    open();
    expect(screen.getByRole("heading", { level: 1, name: "Characters" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Each character keeps the same look on every page. Change the description to change how they are drawn.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Saving a change redraws every picture in this book. Pages you already approved will need checking again."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to pages" })).toHaveAttribute("href", `/books/${BOOK_ID}`);
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", `/books/${BOOK_ID}`);
    expect(screen.getByRole("img", { name: "Reference picture of The shepherd" })).toHaveAttribute(
      "src",
      fileAt("character-1").url,
    );
    expect(names().map((box) => (box as HTMLInputElement).value)).toEqual(["The shepherd", "The little sheep"]);
    expect(looks()[0]).toHaveValue("A kind man with a staff.");
    expect(names()[0]).toHaveAttribute("maxlength", "80");
    expect(looks()[0]).toHaveAttribute("maxlength", "1500");
    expect(looks()[0]).toHaveAttribute("rows", "6");
    expect(screen.queryByRole("button", { name: /add|remove|new look/i })).not.toBeInTheDocument();
    expect(screen.queryByText(BUSY)).not.toBeInTheDocument();
  });

  it("keeps an empty place for a character with no picture", () => {
    open(bookWith({}, [{ ...SHEPHERD, reference: null as never }]));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

describe("what can be saved", () => {
  it("is nothing until something differs, spaces at the ends aside", async () => {
    open();
    expect(save()).toHaveTextContent(SAVE);
    expect(save()).toBeDisabled();
    await userEvent.type(names()[0]!, "  ");
    expect(save()).toBeDisabled();
    await userEvent.type(names()[0]!, "Ben");
    expect(save()).toBeEnabled();
    await retype(names()[0]!, " The shepherd ");
    expect(save()).toBeDisabled();
  });

  it("sends only the changed ones, trimmed, with the price shown", async () => {
    open();
    changeCharacters.mockReturnValue(later().promise);
    await retype(looks()[1]!, "  A black sheep.  ");
    await press();

    expect(changeCharacters).toHaveBeenCalledWith({
      bookId: BOOK_ID,
      changes: [{ characterId: SHEEP.id, description: "A black sheep." }],
      shownCost: { credits: 3, kind: "picture" },
    });
  });

  it("sends a new name alone, so an old look in this tab undoes nothing", async () => {
    open();
    changeCharacters.mockReturnValue(later().promise);
    await retype(names()[0]!, "Ben");
    await press();
    expect(changeCharacters.mock.calls[0]![0].changes).toEqual([{ characterId: SHEPHERD.id, name: "Ben" }]);
  });

  it.each([
    ["name", () => names()[0]!, "Write a name"],
    ["look", () => looks()[0]!, "Say how this character looks"],
  ])("is held by a blank %s", async (_, box, words) => {
    open();
    await retype(names()[1]!, "Snow");
    await retype(box(), "  ");

    expect(screen.getByText(words)).toHaveAttribute("role", "status");
    expect(box()).toHaveAttribute("aria-invalid", "true");
    expect(box()).toHaveAccessibleDescription(words);
    expect(save()).toBeDisabled();
  });

  it("is held with a line when there is no price", async () => {
    open(bookWith({ costs: { "cost:characters": null } }));
    await retype(names()[0]!, "Ben");
    expect(save()).toBeDisabled();
    expect(screen.getByText("Prices are not set up yet")).toBeInTheDocument();
  });
});

describe("what is typed", () => {
  it("does not rename the picture until it is saved", async () => {
    open();
    await retype(names()[0]!, "Ben");
    expect(screen.getByRole("img", { name: "Reference picture of The shepherd" })).toBeInTheDocument();
  });

  it("stays when the book is read again, and a change from another tab shows where nothing was typed", async () => {
    open();
    await retype(names()[0]!, "Ben");
    await readAgain(
      bookWith({ time: 2 }, [
        { ...SHEPHERD, name: "A shepherd", description: "A tall man." },
        { ...SHEEP, name: "Snow" },
      ]),
    );

    expect(readBook).toHaveBeenCalled();
    expect(names()[0]).toHaveValue("Ben");
    expect(looks()[0]).toHaveValue("A tall man.");
    expect(names()[1]).toHaveValue("Snow");
  });

  it("stays when the book is read again with nothing changed, a space at the end too", async () => {
    open();
    await userEvent.type(names()[0]!, " ");
    await readAgain(bookWith({ time: 2 }));
    expect(names()[0]).toHaveValue("The shepherd ");
  });

  it("goes when it was no change, so a newer name shows", async () => {
    open();
    await userEvent.type(names()[0]!, " ");
    await readAgain(bookWith({ time: 2 }, [{ ...SHEPHERD, name: "Ben" }, SHEEP]));
    expect(names()[0]).toHaveValue("Ben");
  });

  it("makes the browser warn only while it differs", async () => {
    open();
    expect(leave()).toBe(false);
    await retype(names()[0]!, "Ben");
    expect(leave()).toBe(true);
    await retype(names()[0]!, "The shepherd");
    expect(leave()).toBe(false);
  });
});

const openFor = (kind: string) => ({ open: kind, failure: null, lastTryFailed: null, newPictureFree: false }) as never;

describe("while the book cannot be changed", () => {
  it.each([
    ["a page's picture is made", () => bookWith({ part: { open: "page_picture" } })],
    ["a voice is made", () => bookWith({ part: { open: "narration" } })],
    ["the cover is made", () => bookWith({ parts: { cover: openFor("cover") } })],
    ["the characters are drawn", () => bookWith({ making: { kind: "characters" } })],
    ["the book is made", () => bookInMaking({ book: { characters: [SHEPHERD, SHEEP] as never } })],
    ["the book failed", () => bookWith({ book: { state: "failed" } })],
    ["the book is a draft", () => bookWith({ book: { state: "draft" } })],
  ])("has its boxes and button off, with the line, while %s", async (_, held) => {
    open();
    await retype(names()[0]!, "Ben");
    const regions = screen.getAllByRole("status");
    await readAgain(held());

    expect(screen.getByText(BUSY)).toHaveAttribute("role", "status");
    expect(regions).toContain(screen.getByText(BUSY));
    expect(names()[0]).toHaveAttribute("readonly");
    expect(looks()[0]).toHaveAttribute("readonly");
    expect(save()).toBeDisabled();
    expect(names()[0]).toHaveValue("Ben");
  });

  it("can be changed once approved", async () => {
    open(bookWith({ book: { state: "approved" } }));
    await retype(names()[0]!, "Ben");
    expect(screen.queryByText(BUSY)).not.toBeInTheDocument();
    expect(save()).toBeEnabled();
  });
});

describe("a press", () => {
  const typeAndPress = async () => {
    open();
    await retype(names()[0]!, "Ben");
    await press();
  };

  it("holds the boxes and the button until the answer", async () => {
    changeCharacters.mockReturnValue(later().promise);
    await typeAndPress();

    expect(names()[0]).toHaveAttribute("readonly");
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(save()).toHaveFocus();
    expect(screen.getByText("Starting...")).toBeInTheDocument();
  });

  it.each([
    [{ status: "refused", reason: "Not for children." }, "Not for children."],
    [{ status: "busy" }, BUSY],
    [{ status: "not_enough_credits" }, "You do not have enough picture credits."],
    [{ status: "not_switched_on" }, "Making books is not switched on here yet."],
    [{ status: "look_again" }, "This book changed. Please look again."],
    [{ status: "error" }, "Something went wrong. Try again."],
  ])("says why above the button, focused, and reads the book again after %o", async (answer, words) => {
    changeCharacters.mockResolvedValue(answer);
    await typeAndPress();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(words);
    expect(alert).toHaveFocus();
    expect(alert.compareDocumentPosition(save()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(readBook).toHaveBeenCalledOnce();
    expect(names()[0]).toHaveValue("Ben");
    expect(save()).toBeEnabled();
  });

  it("says it is busy once, and no more when the job has ended", async () => {
    changeCharacters.mockResolvedValue({ status: "busy" });
    open();
    await retype(names()[0]!, "Ben");
    serverHas(bookWith({ part: { open: "narration" } }));
    await press();
    expect(screen.getAllByText(BUSY)).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await readAgain(bookWith({ time: 2 }));
    expect(screen.queryByText(BUSY)).not.toBeInTheDocument();
  });

  it("drops the busy message when the book changes, and focus in it goes to the heading", async () => {
    changeCharacters.mockResolvedValue({ status: "busy" });
    await typeAndPress();
    expect(screen.getByRole("alert")).toHaveFocus();

    await readAgain(bookWith({ part: { open: "narration" }, time: 2 }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("leaves focus where the grown-up has gone to since", async () => {
    const answer = later();
    changeCharacters.mockReturnValue(answer.promise);
    await typeAndPress();
    await userEvent.click(looks()[1]!);
    await act(async () => answer.give({ status: "error" }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(looks()[1]).toHaveFocus();
  });

  it("shows the new price after the old one was refused", async () => {
    changeCharacters.mockResolvedValue({ status: "price_changed" });
    open();
    await retype(names()[0]!, "Ben");
    serverHas(bookWith({ costs: { "cost:characters": { credits: 5, kind: "picture" } } }));
    await press();

    expect(save()).toHaveTextContent("Save and redraw pictures · 5 picture credits");
    expect(screen.getByRole("alert")).toHaveTextContent("The price of this has changed.");
  });

  it("asks no one before the page goes to the book once it has started", async () => {
    changeCharacters.mockResolvedValue({ status: "started" });
    open();
    await retype(names()[0]!, "Ben");
    expect(leave()).toBe(true);
    // As after the action's redirect: no answer, and the page on its way out but still up.
    redirected.now = true;
    await press();

    expect(changeCharacters).toHaveBeenCalledOnce();
    expect(leave()).toBe(false);
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(readBook).not.toHaveBeenCalled();
  });

  it("hands the action's redirect to Next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const caught = vi.fn();
    changeCharacters.mockImplementation(async () => redirect(`/books/${BOOK_ID}`));
    open(bookWith(), caught);
    await retype(names()[0]!, "Ben");
    await press();

    // The error reaches the boundary after the press on a busy machine.
    await vi.waitFor(() => expect(caught).toHaveBeenCalled(), { timeout: 10_000 });
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining(`/books/${BOOK_ID}`) });
  }, 15_000);
});
