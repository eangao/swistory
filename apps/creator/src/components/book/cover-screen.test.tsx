/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookShown } from "@/lib/book-shown";
import { seenCover } from "@/lib/review-rules";
import {
  approveCover,
  drawCover,
  later,
  makeNewCover,
  readBook,
  resetActions,
  saveBookTitle,
  serverHas,
} from "@/testing/book-actions";
import { pictureFails, pictureLoads, picturesLoad } from "@/testing/pictures";
import { BOOK_ID, bookInMaking, fileAt, shownBook } from "@/testing/shown";
import { CoverScreen } from "./cover-screen";

vi.mock("@/server/book-actions", () => import("@/testing/book-actions"));
vi.mock("@/server/book-edit-actions", () => import("@/testing/book-actions"));

const BUSY = "Something is still being made for this book. Try again in a moment.";
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const titleBox = () => screen.getByRole("textbox", { name: "Title" });
const top = () => button("Top");
const bottom = () => button("Bottom");
const reference = () => screen.getByRole("switch", { name: "Show the Bible reference on the cover" });
const approve = () => button("Approve cover");
const newPicture = () => button(/New cover picture/);
const open = (shown: BookShown) => {
  serverHas(shown);
  return render(<CoverScreen initial={shown} />);
};
const place = (titlePosition: "top" | "bottom", showReference = true) => ({ titlePosition, showReference });
const answers = (action: typeof drawCover, status: string) => action.mockResolvedValue({ status });

beforeEach(() => {
  picturesLoad();
  resetActions();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the cover screen", () => {
  it("has its heading, its words, the way back, and the titled picture", () => {
    open(shownBook());
    expect(screen.getByRole("heading", { level: 1, name: "Book cover" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "The cover picture is drawn without words. We place the title on top, so it is always spelled correctly and easy to change.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to pages" })).toHaveAttribute("href", `/books/${BOOK_ID}`);
    expect(screen.getByRole("img", { name: "The cover of The Lost Sheep" })).toHaveAttribute(
      "src",
      fileAt("cover-titled").url,
    );
    expect(top()).toHaveAttribute("aria-pressed", "true");
    expect(bottom()).toHaveAttribute("aria-pressed", "false");
    expect(reference()).toBeChecked();
    expect(screen.queryByText(BUSY)).not.toBeInTheDocument();
  });

  it("says the cover can be downloaded once every page is approved, with no download until then", () => {
    open(shownBook({ cover: { approved: true } }));
    expect(screen.getByText("You can download the cover once every page is approved.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "With title" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Picture only" })).not.toBeInTheDocument();
  });

  it("offers the cover both ways once the book is approved", () => {
    open(shownBook({ book: { state: "approved" }, cover: { approved: true } }));
    expect(screen.getByRole("heading", { level: 2, name: "Download the cover" })).toBeInTheDocument();
    expect(button("With title")).toBeEnabled();
    expect(button("Picture only")).toBeEnabled();
    expect(screen.queryByText("You can download the cover once every page is approved.")).not.toBeInTheDocument();
  });

  it("has no switch for a character-building story", () => {
    open(shownBook({ book: { kind: "character", scriptureRef: null, value: "Kindness" } }));
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });
});

describe("the title", () => {
  it("holds at most 120 letters and offers to save only what differs", async () => {
    open(shownBook());
    expect(titleBox()).toHaveValue("The Lost Sheep");
    expect(titleBox()).toHaveAttribute("maxlength", "120");
    expect(screen.queryByRole("button", { name: "Save title" })).not.toBeInTheDocument();

    await userEvent.type(titleBox(), " ");
    expect(screen.queryByRole("button", { name: "Save title" })).not.toBeInTheDocument();
    await userEvent.type(titleBox(), "Found");
    expect(button("Save title")).toBeEnabled();

    await press("Put back the title");
    expect(titleBox()).toHaveValue("The Lost Sheep");
  });

  it("keeps what is typed when the book is read again", async () => {
    open(shownBook());
    await userEvent.type(titleBox(), " again");
    serverHas(shownBook({ time: 2 }));
    await act(async () => void fireEvent.error(screen.getByRole("img")));

    expect(readBook).toHaveBeenCalled();
    expect(titleBox()).toHaveValue("The Lost Sheep again");
  });

  it("shows a title changed elsewhere when nothing is typed, or only what was saved before", async () => {
    open(shownBook());
    serverHas(shownBook({ book: { title: "Found" }, time: 2 }));
    await act(async () => void fireEvent.error(screen.getByRole("img")));
    expect(titleBox()).toHaveValue("Found");
  });

  it("saves it trimmed, and is off for approving until then", async () => {
    open(shownBook());
    await userEvent.clear(titleBox());
    await userEvent.type(titleBox(), " Found  ");
    expect(approve()).toBeDisabled();
    expect(screen.getByText("Save what you typed, or put it back, before you approve the cover.")).toBeInTheDocument();

    saveBookTitle.mockResolvedValue({ status: "saved" });
    serverHas(shownBook({ book: { title: "Found" } }));
    await press("Save title");

    expect(saveBookTitle).toHaveBeenCalledWith({ bookId: BOOK_ID, title: "Found" });
    expect(screen.getByText("Saved")).toHaveFocus();
    expect(titleBox()).toHaveValue("Found");
    expect(approve()).toBeEnabled();
  });

  it("will not save an empty one, and says why a save was refused", async () => {
    open(shownBook());
    await userEvent.clear(titleBox());
    expect(screen.getByText("Write a title for the book")).toBeInTheDocument();
    expect(button("Save title")).toBeDisabled();

    await userEvent.type(titleBox(), "Bad");
    saveBookTitle.mockResolvedValue({ status: "refused", reason: "Not for children." });
    await press("Save title");
    expect(screen.getByRole("alert")).toHaveTextContent("Not for children.");

    saveBookTitle.mockResolvedValue({ status: "look_again" });
    await press("Save title");
    expect(screen.getByRole("alert")).toHaveTextContent("This cover changed. Please look again.");
  });
});

describe("where the title sits", () => {
  it("shows the pressed place at once, with every control off until it is drawn", async () => {
    const answer = later();
    drawCover.mockReturnValue(answer.promise);
    open(shownBook());
    await press("Bottom");

    expect(drawCover).toHaveBeenCalledWith({ bookId: BOOK_ID, place: place("bottom") });
    expect(bottom()).toHaveAttribute("aria-pressed", "true");
    expect(top()).toHaveAttribute("aria-pressed", "false");
    expect(bottom()).toHaveFocus();
    expect(top()).toHaveAttribute("aria-disabled", "true");
    expect(reference()).toHaveAttribute("aria-disabled", "true");
    expect(titleBox()).toHaveAttribute("readonly");
    expect(newPicture()).toBeDisabled();
    expect(approve()).toBeDisabled();
    expect(screen.getByText("Putting the title on...")).toBeInTheDocument();
    await press("Top");
    await userEvent.click(reference());
    expect(drawCover).toHaveBeenCalledOnce();

    serverHas(shownBook({ cover: { titlePosition: "bottom" } }));
    await act(async () => answer.give({ status: "drawn" }));
    expect(bottom()).toHaveAttribute("aria-pressed", "true");
    expect(top()).not.toHaveAttribute("aria-disabled");
    expect(approve()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does nothing for the place it already has", async () => {
    open(shownBook());
    await press("Top");
    expect(drawCover).not.toHaveBeenCalled();
  });

  it("keeps the choice saved while there is no art to draw on", async () => {
    const noArt = { art: null, titled: null, artState: "failed" } as const;
    open(shownBook({ cover: noArt }));
    answers(drawCover, "no_art");
    serverHas(shownBook({ cover: { ...noArt, titlePosition: "bottom" } }));
    await press("Bottom");

    expect(bottom()).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["busy", BUSY],
    ["changed", "This cover changed. Please look again."],
    ["gone", "This book is already gone."],
    ["error", "Something went wrong. Try again."],
  ])("puts it back and says why after %s", async (status, words) => {
    open(shownBook());
    answers(drawCover, status);
    await press("Bottom");

    expect(top()).toHaveAttribute("aria-pressed", "true");
    expect(bottom()).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("alert")).toHaveTextContent(words);
  });

  it("draws it again without the reference", async () => {
    open(shownBook());
    answers(drawCover, "drawn");
    serverHas(shownBook({ cover: { showReference: false } }));
    await userEvent.click(reference());

    expect(drawCover).toHaveBeenCalledWith({ bookId: BOOK_ID, place: place("top", false) });
    expect(reference()).not.toBeChecked();
  });

  it("waits for a title that is being drawn by itself, and is on again if that failed", async () => {
    const answer = later();
    drawCover.mockReturnValueOnce(answer.promise);
    open(shownBook({ cover: { titled: null } }));
    expect(drawCover).toHaveBeenCalledWith({ bookId: BOOK_ID });
    expect(bottom()).toHaveAttribute("aria-disabled", "true");
    expect(approve()).toBeDisabled();
    await press("Bottom");
    expect(drawCover).toHaveBeenCalledOnce();

    await act(async () => answer.give({ status: "error" }));
    expect(screen.getByText("The title could not be put on the cover.")).toBeInTheDocument();
    expect(approve()).toBeDisabled();
    await press("Bottom");
    expect(drawCover).toHaveBeenLastCalledWith({ bookId: BOOK_ID, place: place("bottom") });
  });
});

describe("a new cover picture", () => {
  it("names its cost and sends the one it showed", async () => {
    open(shownBook());
    makeNewCover.mockResolvedValue({ status: "started" });
    await press("New cover picture · 1 picture credit");
    expect(makeNewCover).toHaveBeenCalledWith({ bookId: BOOK_ID, shownCost: { credits: 1, kind: "picture" } });
  });

  it("lays a soft cover over the old picture while it is made, with the controls off", () => {
    open(shownBook({ parts: { cover: { open: "cover", failure: null, lastTryFailed: null, newPictureFree: false } } }));
    expect(screen.getByRole("img")).toHaveAttribute("src", fileAt("cover-titled").url);
    expect(screen.getByText("Drawing a new cover picture...")).toBeInTheDocument();
    expect(screen.getByText(BUSY)).toBeInTheDocument();
    expect(newPicture()).toBeDisabled();
    expect(approve()).toBeDisabled();
    expect(top()).toHaveAttribute("aria-disabled", "true");
    expect(reference()).toHaveAttribute("aria-disabled", "true");
    expect(titleBox()).toHaveAttribute("readonly");
  });

  it("says that the last try failed", () => {
    open(shownBook({ parts: { cover: { open: null, failure: null, lastTryFailed: "provider_down", newPictureFree: false } } }));
    expect(screen.getByText("The new picture could not be made. Your picture credit came back.")).toBeInTheDocument();
  });

  it("turns everything off when the characters are being drawn again from another tab", () => {
    open(
      shownBook({
        making: { kind: "characters", cover: { state: "drawing", picture: null } },
        parts: { cover: { open: "characters", failure: null, lastTryFailed: null, newPictureFree: false } },
      }),
    );
    expect(screen.getByText(BUSY)).toBeInTheDocument();
    expect(newPicture()).toBeDisabled();
    expect(approve()).toBeDisabled();
    expect(bottom()).toHaveAttribute("aria-disabled", "true");
    expect(titleBox()).toHaveAttribute("readonly");
  });

  it("holds the same while the whole book is being made", () => {
    open(bookInMaking());
    expect(screen.getByText(BUSY)).toBeInTheDocument();
    expect(newPicture()).toBeDisabled();
  });
});

describe("approving the cover", () => {
  it("sends what is shown, and then says it is approved", async () => {
    const shown = shownBook();
    open(shown);
    approveCover.mockResolvedValue({ status: "approved" });
    serverHas(shownBook({ cover: { approved: true } }));
    await press("Approve cover");

    expect(approveCover).toHaveBeenCalledWith({ bookId: BOOK_ID, seen: seenCover(shown) });
    expect(screen.getByText("Approved")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Approve cover" })).not.toBeInTheDocument();
  });

  describe("waits for its picture", () => {
    const HINT = "You can approve the cover once its picture shows.";
    const picture = () => screen.getByRole("img", { name: "The cover of The Lost Sheep" });
    beforeEach(() => void vi.restoreAllMocks());

    it("to load, and says so", async () => {
      open(shownBook());
      expect(approve()).toBeDisabled();
      expect(approve()).toHaveAccessibleDescription(HINT);
      await pictureLoads(picture());
      expect(approve()).toBeEnabled();
    });

    it("when it changes under the button, which keeps focus", async () => {
      open(shownBook());
      await pictureLoads(picture());
      approveCover.mockResolvedValue({ status: "changed" });
      serverHas(shownBook({ cover: { titled: fileAt("cover-new") } }));
      await press("Approve cover");
      expect(picture()).toHaveAttribute("src", fileAt("cover-new").url);
      expect(approve()).toHaveFocus();
      expect(approve()).toHaveAttribute("aria-disabled", "true");
      expect(screen.getByText(HINT)).toBeInTheDocument();
      await pictureLoads(picture());
      expect(approve()).not.toHaveAttribute("aria-disabled", "true");
    });

    it("that never comes, with a line in its place", async () => {
      open(shownBook());
      serverHas(shownBook({ time: 2 }));
      await pictureFails(picture());
      await pictureFails(picture());
      expect(
        screen.getByText("This picture could not be loaded. Check your connection and load the page again."),
      ).toBeInTheDocument();
      expect(approve()).toBeDisabled();
    });
  });

  it("says that the cover changed", async () => {
    open(shownBook());
    approveCover.mockResolvedValue({ status: "changed" });
    await press("Approve cover");
    expect(screen.getByRole("alert")).toHaveTextContent("This cover changed. Please look again.");
  });
});

/** Reads the book again, as a picture's new address does, and finds `next`. */
async function readAgain(next: BookShown) {
  serverHas(next);
  await act(async () => void fireEvent.error(screen.getByRole("img")));
}

const coverJob = { cover: { open: "cover", failure: null, lastTryFailed: null, newPictureFree: false } } as const;
const busyLine = () => screen.getByText(BUSY);
const saveTitle = () => button("Save title");

describe("a book that stops being one that can be checked", () => {
  it.each(["failed", "draft"] as const)("turns every control off with the line when it reads as %s", async (state) => {
    open(shownBook());
    const status = screen.getAllByRole("status");
    await readAgain(shownBook({ book: { state }, time: 2 }));

    expect(busyLine()).toHaveAttribute("role", "status");
    expect(status).toContain(busyLine());
    expect(newPicture()).toBeDisabled();
    expect(approve()).toBeDisabled();
    expect(top()).toHaveAttribute("aria-disabled", "true");
    expect(reference()).toHaveAttribute("aria-disabled", "true");
    expect(titleBox()).toHaveAttribute("readonly");
  });
});

describe("while the screen draws", () => {
  const trouble = () => button("Try again");

  async function failedTitle() {
    drawCover.mockResolvedValueOnce({ status: "error" });
    open(shownBook({ cover: { titled: null } }));
    await screen.findByText("The title could not be put on the cover.");
  }

  it("holds Try again while a pressed place is drawn", async () => {
    await failedTitle();
    drawCover.mockReturnValue(later().promise);
    await press("Bottom");
    expect(trouble()).toBeDisabled();
    await userEvent.click(trouble());
    expect(drawCover).toHaveBeenCalledTimes(2);
  });

  it("holds Try again and the place while the title is saved", async () => {
    await failedTitle();
    saveBookTitle.mockReturnValue(later().promise);
    await userEvent.type(titleBox(), " again");
    await press("Save title");

    expect(trouble()).toBeDisabled();
    expect(top()).toHaveAttribute("aria-disabled", "true");
    expect(reference()).toHaveAttribute("aria-disabled", "true");
    await press("Bottom");
    await userEvent.click(reference());
    expect(drawCover).toHaveBeenCalledOnce();
  });
});

describe("the switch while it is off", () => {
  it("sends nothing while a job holds the cover", async () => {
    open(shownBook({ parts: coverJob }));
    await userEvent.click(reference());
    expect(drawCover).not.toHaveBeenCalled();
  });

  it("sends nothing while the title is drawn by itself", async () => {
    drawCover.mockReturnValue(later().promise);
    open(shownBook({ cover: { titled: null } }));
    await userEvent.click(reference());
    expect(drawCover).toHaveBeenCalledOnce();
  });

  it("keeps focus after a press", async () => {
    drawCover.mockReturnValue(later().promise);
    open(shownBook());
    await userEvent.click(reference());
    expect(drawCover).toHaveBeenCalledOnce();
    expect(reference()).toHaveFocus();
    expect(reference()).toHaveAttribute("tabindex", "0");
  });
});

describe("saving the title while it cannot be saved", () => {
  it("is off while a place is drawn", async () => {
    drawCover.mockReturnValue(later().promise);
    open(shownBook());
    await userEvent.type(titleBox(), " again");
    await press("Bottom");
    expect(saveTitle()).toBeDisabled();
  });

  it("is off once the cover is held", async () => {
    open(shownBook());
    await userEvent.type(titleBox(), " again");
    await readAgain(shownBook({ parts: coverJob, time: 2 }));
    expect(saveTitle()).toBeDisabled();
  });

  it("shows a newer title when only a space was added to the old one", async () => {
    open(shownBook());
    await userEvent.type(titleBox(), " ");
    await readAgain(shownBook({ book: { title: "Found" }, time: 2 }));
    expect(titleBox()).toHaveValue("Found");
  });
});

describe("busy words and old messages", () => {
  it("says book, not page, for a new picture and for the title", async () => {
    open(shownBook());
    makeNewCover.mockResolvedValue({ status: "busy" });
    await press(/New cover picture/);
    expect(screen.getByRole("alert")).toHaveTextContent(BUSY);
    cleanup();

    open(shownBook());
    saveBookTitle.mockResolvedValue({ status: "busy" });
    await userEvent.type(titleBox(), " again");
    await press("Save title");
    expect(screen.getByRole("alert")).toHaveTextContent(BUSY);
  });

  it("says it once when the cover turns out to be held", async () => {
    open(shownBook());
    makeNewCover.mockResolvedValue({ status: "busy" });
    serverHas(shownBook({ parts: coverJob }));
    await press(/New cover picture/);
    expect(screen.getAllByText(BUSY)).toHaveLength(1);
    await readAgain(shownBook({ time: 2 }));
    expect(screen.queryByText(BUSY)).not.toBeInTheDocument();
  });

  it.each([
    [
      "a title save",
      async () => {
        await userEvent.type(titleBox(), " again");
        saveBookTitle.mockReturnValue(later().promise);
        await press("Save title");
      },
    ],
    [
      "an approval",
      async () => {
        approveCover.mockReturnValue(later().promise);
        await press("Approve cover");
      },
    ],
  ])("forgets what was said of a place when %s begins", async (_, begin) => {
    open(shownBook());
    answers(drawCover, "error");
    await press("Bottom");
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await begin();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("focus on a button that goes off", () => {
  it("stays on New cover picture once it has started", async () => {
    open(shownBook());
    makeNewCover.mockResolvedValue({ status: "started" });
    serverHas(shownBook({ parts: coverJob }));
    await press(/New cover picture/);

    expect(newPicture()).toHaveFocus();
    expect(newPicture()).toHaveAttribute("aria-disabled", "true");
    expect(newPicture()).not.toBeDisabled();
    await userEvent.click(newPicture());
    expect(makeNewCover).toHaveBeenCalledOnce();

    await userEvent.tab();
    expect(newPicture()).toBeDisabled();
  });

  it("stays on Save title when the cover becomes held", async () => {
    open(shownBook());
    saveBookTitle.mockResolvedValue({ status: "busy" });
    serverHas(shownBook({ parts: coverJob }));
    await userEvent.type(titleBox(), " again");
    await press("Save title");

    expect(saveTitle()).toHaveFocus();
    expect(saveTitle()).not.toBeDisabled();
    await userEvent.click(saveTitle());
    expect(saveBookTitle).toHaveBeenCalledOnce();
  });
});

describe("leaving with a title not saved", () => {
  const leave = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("makes the browser warn only while something is typed", async () => {
    open(shownBook());
    expect(leave()).toBe(false);
    await userEvent.type(titleBox(), " again");
    expect(leave()).toBe(true);
    await press("Put back the title");
    expect(leave()).toBe(false);
  });
});
