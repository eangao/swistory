/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirect } from "next/navigation";
import { startTransition, useState } from "react";
import type { DraftChoices, OpenDraft, PlanAnswer } from "@/lib/create-state";
import type { BookCosts } from "@/server/book-costs";
import type { IdeaAnswer, IdeasAnswer } from "@/server/create-actions";
import type { SaveAnswer, StartAnswer } from "@/server/drafts";
import { Boundary } from "@/testing/boundary";
import { CreateScreen } from "./create-screen";

type Asked = Pick<DraftChoices, "kind" | "idea" | "ageBand" | "pageCount"> & { bookId: string | null };
const writeStoryPlan = vi.fn<(input: Asked) => Promise<PlanAnswer>>();
const saveDraft = vi.fn<(input: { bookId: string | null; choices: DraftChoices }) => Promise<SaveAnswer>>();
const startStoryBook = vi.fn<(input: { bookId: string; choices: DraftChoices }) => Promise<StartAnswer>>();
const suggestIdeas = vi.fn<(input: Pick<Asked, "kind" | "ageBand">) => Promise<IdeasAnswer>>();
const writeIdeaFromChips = vi.fn<() => Promise<IdeaAnswer>>();
vi.mock("@/server/create-actions", () => ({
  suggestIdeas: (input: never) => suggestIdeas(input),
  writeIdeaFromChips: () => writeIdeaFromChips(),
  writeStoryPlan: (input: never) => writeStoryPlan(input),
  saveDraft: (input: never) => saveDraft(input),
  startStoryBook: (input: never) => startStoryBook(input),
}));

const id = "0b1f4a52-7b1e-4f0e-9a3d-2f7c1d9e5a10";
const costs: BookCosts = {
  6: { credits: 1, kind: "picture" },
  10: { credits: 2, kind: "picture" },
  14: { credits: 3, kind: "picture" },
};
const ready: PlanAnswer = {
  status: "ready",
  plan: "A shepherd looks for one lost sheep.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  suggestedStyleIds: ["paper-cutout", "clay-3d"],
  otherVersion: null,
};
const draft: OpenDraft = {
  id,
  otherVersion: null,
  choices: {
    kind: "bible",
    idea: "the lost sheep",
    storyPlan: "A shepherd counts his sheep.",
    scriptureRef: "Luke 15:3-7",
    value: null,
    ageBand: "3-5",
    pageCount: 10,
    styleId: "flat-pastel",
  },
};

const ideaBox = () => screen.getByRole("textbox", { name: "Your idea, in your own words" });
const planBox = () => screen.getByRole("textbox", { name: "Story plan, made from your idea" });
const noPlanBox = () => expect(screen.queryByRole("textbox", { name: /^Story plan/ })).not.toBeInTheDocument();
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const styles = () => within(screen.getByRole("group", { name: "Picture style" }));
const writeButton = () => button("Write my story plan");
const startButton = () => button(/^Create my story book/);
const isOff = (element: HTMLElement) =>
  (element as HTMLButtonElement).disabled || element.getAttribute("aria-disabled") === "true";
const alertSaying = (text: string) =>
  waitFor(() => expect(screen.getAllByRole("alert").map((each) => each.textContent)).toContainEqual(expect.stringContaining(text)));
const announced = () => screen.getAllByRole("status").map((each) => each.textContent);

const show = (props: Partial<Parameters<typeof CreateScreen>[0]> = {}) =>
  render(<CreateScreen draft={null} costs={costs} jesus="face" stylePictures={{}} {...props} />);
/** From an empty screen to the answer for an idea. */
async function ask(answer: PlanAnswer, idea = "the lost sheep") {
  writeStoryPlan.mockResolvedValueOnce(answer);
  show();
  await userEvent.type(ideaBox(), idea);
  await userEvent.click(writeButton());
}
const askReady = async () => {
  await ask(ready);
  await screen.findByText("Saved");
};
/** An answer that comes when the test says so. */
function later<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer: (value: T) => act(async () => answer(value)) };
}
/** Stands for a link: Next's navigation is a transition too. */
function Elsewhere() {
  const [place, setPlace] = useState("Leave");
  return (
    <button type="button" onClick={() => startTransition(() => setPlace("Left"))}>
      {place}
    </button>
  );
}
const showWithLink = (opened: OpenDraft | null = null) =>
  render(
    <>
      <CreateScreen draft={opened} costs={costs} jesus="face" stylePictures={{}} />
      <Elsewhere />
    </>,
  );

beforeEach(() => {
  writeStoryPlan.mockReset().mockResolvedValue(ready);
  saveDraft.mockReset().mockResolvedValue({ status: "saved", bookId: id });
  startStoryBook.mockReset().mockResolvedValue({ status: "error" });
  suggestIdeas.mockReset().mockResolvedValue({ status: "ready", ideas: ["A kind fox", "A lost lamb", "A small boat"] });
  writeIdeaFromChips.mockReset().mockResolvedValue({ status: "ready", idea: "Esther is brave." });
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/create");
});
afterEach(cleanup);

describe("an empty screen", () => {
  it("asks for the kind and the idea, and has nothing to start", () => {
    show();

    expect(screen.getByRole("heading", { level: 1, name: "What story shall we make?" })).toBeInTheDocument();
    expect(screen.getByText("Choose the kind of story, then tell us your idea.")).toBeInTheDocument();
    expect(button(/^Bible story/)).toHaveAttribute("aria-pressed", "true");
    expect(button(/^Character-building story/)).toHaveAttribute("aria-pressed", "false");
    expect(writeButton()).toBeDisabled();
    noPlanBox();
    expect(startButton()).toBeDisabled();
    expect(startButton()).toHaveAccessibleDescription("Write a story plan first");
    expect(screen.getByText("We will suggest two once your story plan is ready")).toBeInTheDocument();
    expect(styles().getAllByRole("button")).toHaveLength(8);
    expect(button("Soft watercolor")).toHaveAttribute("aria-pressed", "true");
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("can write once the idea has words, not only spaces", async () => {
    show();
    await userEvent.type(ideaBox(), "   ");
    expect(writeButton()).toBeDisabled();

    await userEvent.type(ideaBox(), "a kind fox");
    expect(writeButton()).toBeEnabled();
  });

  it("tells about the Bible's words for a Bible story only", async () => {
    const notice =
      "You can paste a passage from any Bible as an idea. The verses in your book always come from the World English Bible or the King James Version. Most other versions need their publisher's permission.";
    show();
    expect(screen.getByText(notice)).toBeInTheDocument();

    await press(/^Character-building story/);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });

  it("asks who the book is for, and describes every age", async () => {
    show();
    const ages = within(screen.getByRole("group", { name: "Who is it for?" }));
    expect(ages.getByRole("button", { name: "3 to 5 A sentence or two per page, read aloud to them." })).toBeInTheDocument();
    expect(ages.getByRole("button", { name: "6 to 8 Short paragraphs, starting to read alone." })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await press("9 to 12 Fuller pages, reads alone.");
    expect(button(/^9 to 12/)).toHaveAttribute("aria-pressed", "true");
    expect(button(/^6 to 8/)).toHaveAttribute("aria-pressed", "false");
  });

  it("shows each length with its pages, reading time, and cost", () => {
    show();
    const lengths = within(screen.getByRole("group", { name: "Length" })).getAllByRole("button");

    expect(lengths.map((each) => each.textContent)).toEqual([
      "Short 6 pages · about 2 minutes to read · 1 picture credit",
      "Medium Suggested 10 pages · about 3 minutes to read · 2 picture credits",
      "Long 14 pages · about 4 minutes to read · 3 picture credits There is more to check before a child can read it.",
    ]);
    expect(button(/^Short/)).toHaveAttribute("aria-pressed", "true");
  });

  it("suggests a length for the age, and leaves the choice alone", async () => {
    show();
    await press(/^9 to 12/);
    expect(button(/^Long Suggested 14 pages/)).toBeEnabled();
    expect(button(/^Medium 10 pages/)).toBeEnabled();
    expect(button(/^Short/)).toHaveAttribute("aria-pressed", "true");

    await press(/^3 to 5/);
    expect(button(/^Short Suggested 6 pages · about 1 minute to read/)).toBeInTheDocument();
  });

  it("leaves the cost out of a length with no price", () => {
    show({ costs: { ...costs, 10: null } });
    expect(button("Medium Suggested 10 pages · about 3 minutes to read")).toBeInTheDocument();
  });

  it("gives back an idea that a reload would lose", async () => {
    window.sessionStorage.setItem("swistory:create-idea", JSON.stringify({ kind: "character", idea: "a kind fox" }));
    show();

    await waitFor(() => expect(ideaBox()).toHaveValue("a kind fox"));
    expect(button(/^Character-building story/)).toHaveAttribute("aria-pressed", "true");
  });
});

describe("writing a plan", () => {
  it("says it is writing, and takes no second press", async () => {
    const plan = later<PlanAnswer>();
    show();
    writeStoryPlan.mockReturnValueOnce(plan.promise);
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.dblClick(writeButton());

    expect(announced()).toContain("Writing your story plan...");
    expect(isOff(writeButton())).toBe(true);
    expect(writeButton()).toHaveFocus();
    expect(writeStoryPlan).toHaveBeenCalledExactlyOnceWith({
      bookId: null,
      kind: "bible",
      idea: "the lost sheep",
      ageBand: "6-8",
      pageCount: 6,
    });

    await plan.answer(ready);
    expect(isOff(writeButton())).toBe(false);
    expect(announced()).toContain("Your story plan is ready");
  });

  it("shows the plan with its badge and the suggested styles, and saves it", async () => {
    await askReady();

    expect(planBox()).toHaveValue("A shepherd looks for one lost sheep.");
    expect(screen.getByText("Bible story · Luke 15:3-7")).toBeInTheDocument();
    expect(button("Try another version")).toBeInTheDocument();
    expect(screen.getByText("You can change these words. Your book is made from this plan.")).toBeInTheDocument();
    expect(styles().getAllByText("Suggested")).toHaveLength(2);
    expect(button("Paper cut-out Suggested")).toHaveAttribute("aria-pressed", "true");
    expect(button("Clay 3D Suggested")).toHaveAttribute("aria-pressed", "false");
    expect(startButton()).toBeEnabled();
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
      bookId: null,
      choices: expect.objectContaining({
        idea: "the lost sheep",
        storyPlan: "A shepherd looks for one lost sheep.",
        styleId: "paper-cutout",
      }),
    });
  });

  it("asks again with the same idea, for the draft it now has", async () => {
    await askReady();
    await press("Try another version");

    expect(writeStoryPlan).toHaveBeenLastCalledWith(expect.objectContaining({ bookId: id, idea: "the lost sheep" }));
  });

  it("asks again with the plan's idea when the box was emptied", async () => {
    await askReady();
    await userEvent.clear(ideaBox());
    expect(writeButton()).toBeDisabled();
    await press("Try another version");

    expect(writeStoryPlan).toHaveBeenLastCalledWith(expect.objectContaining({ idea: "the lost sheep" }));
  });

  it("drops an answer for a kind that was changed", async () => {
    const plan = later<PlanAnswer>();
    show();
    writeStoryPlan.mockReturnValueOnce(plan.promise);
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());
    await press(/^Character-building story/);
    expect(writeButton()).toBeEnabled();

    await plan.answer(ready);
    noPlanBox();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("does not hold up a link while it writes", async () => {
    const plan = later<PlanAnswer>();
    showWithLink();
    writeStoryPlan.mockReturnValueOnce(plan.promise);
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());
    await press("Leave");

    expect(button("Left")).toBeInTheDocument();
    await plan.answer(ready);
  });

  it("takes no harm from an answer after the page was left", async () => {
    const plan = later<PlanAnswer>();
    const { unmount } = show();
    writeStoryPlan.mockReturnValueOnce(plan.promise);
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());
    unmount();
    await plan.answer(ready);

    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("names a version it does not offer", async () => {
    await ask({ ...ready, otherVersion: { name: "NIV", bible: "World English Bible" } });

    await waitFor(() =>
      expect(announced()).toContain(
        "You mentioned the NIV. swiStories does not offer that version. Verses in this book will come from the World English Bible.",
      ),
    );
  });

  it("has a region for that on the page before it is said", async () => {
    show();
    const regions = screen.getAllByRole("status");
    writeStoryPlan.mockResolvedValueOnce({ ...ready, otherVersion: { name: "NIV", bible: "World English Bible" } });
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());

    const notice = await screen.findByText(/^You mentioned the NIV\./);
    expect(regions).toContain(notice.closest('[role="status"]'));
    expect(notice.parentElement!.closest('[role="status"] [role="status"]')).toBeNull();
  });

  it("leaves a redirect to Next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const caught = vi.fn();
    writeStoryPlan.mockImplementationOnce(async () => redirect("/sign-in"));
    render(
      <Boundary caught={caught}>
        <CreateScreen draft={null} costs={costs} jesus="face" stylePictures={{}} />
      </Boundary>,
    );
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());

    await waitFor(() => expect(caught).toHaveBeenCalledOnce());
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining("/sign-in") });
    vi.restoreAllMocks();
  });
});

describe("when there is no plan to show", () => {
  const noMatch: PlanAnswer = {
    status: "no_match",
    passages: [
      { reference: "Matthew 21:1-11", firstWords: "When they came near to Jerusalem..." },
      { reference: "Mark 4:35-41", firstWords: "On that day, when evening had come..." },
    ],
    otherVersion: null,
  };

  it("offers the nearest passages, and writes from the one tapped", async () => {
    await ask(noMatch, "Jesus rides a dragon");

    expect(await screen.findByRole("heading", { name: "We could not find this story in the Bible" })).toBeInTheDocument();
    expect(
      screen.getByText("Bible stories here always stay true to the Bible. You could choose one of these instead:"),
    ).toBeInTheDocument();
    expect(button("Mark 4:35-41 On that day, when evening had come...")).toBeInTheDocument();
    expect(startButton()).toBeDisabled();

    await press(/^Matthew 21:1-11/);
    expect(ideaBox()).toHaveValue("The story in Matthew 21:1-11");
    expect(writeStoryPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "bible", idea: "The story in Matthew 21:1-11" }),
    );
    expect(planBox()).toBeInTheDocument();
  });

  it.each([
    ["no match", noMatch, "We could not find this story in the Bible"],
    [
      "no passage",
      { status: "no_passage", reason: "not_found", otherVersion: null } as const,
      "We could not find a Bible passage for this idea. Try saying it another way.",
    ],
    [
      "a passage too long",
      { status: "no_passage", reason: "too_long", otherVersion: null } as const,
      "That passage is too long for one book. Try one part of it.",
    ],
  ])("after %s, can become a character-building story with the same idea", async (_, answer, words) => {
    await ask(answer, "Jesus rides a dragon");
    await alertSaying(words);

    await press("Make it a character-building story instead");
    expect(button(/^Character-building story/)).toHaveAttribute("aria-pressed", "true");
    expect(ideaBox()).toHaveValue("Jesus rides a dragon");
    expect(writeStoryPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "character", idea: "Jesus rides a dragon" }),
    );
  });

  it("gives the reason for a refusal, keeps the idea, and goes back to it", async () => {
    await ask({ status: "declined", reason: "Not for children.", otherVersion: null }, "a monster");
    await alertSaying("Not for children.");
    expect(saveDraft).not.toHaveBeenCalled();

    await press("Try a different idea");
    expect(ideaBox()).toHaveValue("a monster");
    expect(ideaBox()).toHaveFocus();
    expect(screen.queryByText("Not for children.")).not.toBeInTheDocument();
  });

  it.each([
    ["an error", () => writeStoryPlan.mockResolvedValueOnce({ status: "error", otherVersion: null })],
    ["an answer that never came", () => writeStoryPlan.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
  ])("after %s, can try again", async (_, arrange) => {
    arrange();
    show();
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());
    await alertSaying("Something went wrong. Try again.");

    await press("Try again");
    expect(writeStoryPlan).toHaveBeenCalledTimes(2);
    expect(planBox()).toBeInTheDocument();
  });

  it("brings the last plan back when another version fails", async () => {
    await askReady();
    writeStoryPlan.mockResolvedValueOnce({ status: "error", otherVersion: null });
    await press("Try another version");

    await alertSaying("Something went wrong. Try again.");
    expect(planBox()).toHaveValue("A shepherd looks for one lost sheep.");
    expect(startButton()).toBeEnabled();
  });

  it("does not lose the focus with the button that was pressed", async () => {
    await askReady();
    const again = later<PlanAnswer>();
    writeStoryPlan.mockReturnValueOnce(again.promise);
    await press("Try another version");

    expect(screen.getByRole("region", { name: "Your story plan" })).toHaveFocus();
    await again.answer(ready);
  });
});

describe("a new version of a plan the grown-up changed", () => {
  const question = "Replace your story plan?";
  const changePlan = async () => {
    await askReady();
    await userEvent.type(planBox(), " He is glad.");
    writeStoryPlan.mockClear();
  };

  it.each(["Try another version", "Write my story plan"])("asks first when %s is pressed", async (name) => {
    await changePlan();
    await press(name);

    expect(screen.getByText(question)).toHaveFocus();
    expect(writeStoryPlan).not.toHaveBeenCalled();
    expect(planBox()).toHaveValue("A shepherd looks for one lost sheep. He is glad.");

    await press("Replace it");
    expect(writeStoryPlan).toHaveBeenCalledOnce();
    expect(screen.queryByText(question)).not.toBeInTheDocument();
  });

  it("asks first when the plan is written again for another age", async () => {
    await changePlan();
    await press(/^3 to 5/);
    await press("Write it again");

    expect(screen.getByText(question)).toBeInTheDocument();
    expect(writeStoryPlan).not.toHaveBeenCalled();
  });

  it("keeps the plan, and the focus near it", async () => {
    await changePlan();
    await press("Try another version");
    await press("Keep mine");

    expect(screen.queryByText(question)).not.toBeInTheDocument();
    expect(planBox()).toHaveValue("A shepherd looks for one lost sheep. He is glad.");
    expect(screen.getByRole("region", { name: "Your story plan" })).toHaveFocus();
    expect(writeStoryPlan).not.toHaveBeenCalled();
  });

  it("does not carry the question over to the next plan", async () => {
    await changePlan();
    await press("Try another version");
    await press(/^Character-building story/);
    await userEvent.click(writeButton());

    await waitFor(() => expect(planBox()).toBeInTheDocument());
    expect(screen.queryByText(question)).not.toBeInTheDocument();
  });

  it("asks for a reopened draft, whose first words nobody kept", async () => {
    show({ draft });
    await press("Try another version");

    expect(screen.getByText(question)).toBeInTheDocument();
    expect(writeStoryPlan).not.toHaveBeenCalled();
  });
});

describe("changing the choices of a plan", () => {
  it("says what the plan was written for, and can keep it or write it again", async () => {
    const note = "This plan was written for ages 6 to 8 and 6 pages";
    await askReady();
    await press(/^3 to 5/);
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(startButton()).toBeEnabled();

    await press("Keep this plan");
    expect(screen.queryByText(note)).not.toBeInTheDocument();

    await press(/^Medium/);
    expect(screen.getByText(note)).toBeInTheDocument();
    await press("Write it again");
    expect(writeStoryPlan).toHaveBeenLastCalledWith(expect.objectContaining({ ageBand: "3-5", pageCount: 10 }));
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it("has a region for that note on the page before it is said", async () => {
    await askReady();
    const regions = screen.getAllByRole("status");
    await press(/^3 to 5/);

    const note = screen.getByText(/^This plan was written for/);
    expect(regions).toContain(note.closest('[role="status"]'));
    expect(note.parentElement!.closest('[role="status"] [role="status"]')).toBeNull();
  });

  it("removes the plan with a change of kind, and turns the start off", async () => {
    await askReady();
    await press(/^Character-building story/);

    noPlanBox();
    expect(ideaBox()).toHaveValue("the lost sheep");
    expect(startButton()).toBeDisabled();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});

describe("the helpers", () => {
  it("stand between the idea and the plan", async () => {
    await askReady();
    const helpers = button("Help me write an idea");

    expect(writeButton().compareDocumentPosition(helpers)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(helpers.compareDocumentPosition(planBox())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("fill the idea and go to it, for the kind and the age chosen", async () => {
    show();
    await press(/^Character-building story/);
    await press(/^3 to 5/);
    await press("Inspire me");
    expect(suggestIdeas).toHaveBeenCalledExactlyOnceWith({ kind: "character", ageBand: "3-5" });
    await press("A lost lamb");

    expect(ideaBox()).toHaveValue("A lost lamb");
    expect(ideaBox()).toHaveFocus();
    expect(writeButton()).toBeEnabled();
  });

  it("fill the box but leave the focus with a grown-up who works on the plan", async () => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    show({ draft });
    await userEvent.clear(ideaBox());
    await press("Esther");
    await press("Write the idea for me");
    await userEvent.type(planBox(), " One is");
    await idea.answer({ status: "ready", idea: "Esther is brave." });
    expect(planBox()).toHaveFocus();
    expect(announced()).toContain("Your idea is ready");
    await userEvent.keyboard(" lost.");

    expect(planBox()).toHaveValue("A shepherd counts his sheep. One is lost.");
    expect(ideaBox()).toHaveValue("Esther is brave.");
  });

  it.each([
    ["the button", () => {}],
    ["nothing, as Safari leaves it after a tap", () => (document.activeElement as HTMLElement).blur()],
  ])("go to the idea they wrote when the focus is still on %s", async (_, leave) => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    show();
    await press("Esther");
    await press("Write the idea for me");
    leave();
    await idea.answer({ status: "ready", idea: "Esther is brave." });

    expect(ideaBox()).toHaveFocus();
    expect(announced()).not.toContain("Your idea is ready");
  });

  it("save a new idea with the plan that stands", async () => {
    show({ draft });
    await press("Esther");
    await press("Write the idea for me");
    await press("Replace it");
    expect(ideaBox()).toHaveValue("Esther is brave.");
    expect(planBox()).toHaveValue("A shepherd counts his sheep.");

    await userEvent.tab();
    expect(saveDraft).toHaveBeenLastCalledWith({
      bookId: id,
      choices: expect.objectContaining({ idea: "Esther is brave." }),
    });
  });

  it("do not hold up a link while they work", async () => {
    const ideas = later<IdeasAnswer>();
    suggestIdeas.mockReturnValueOnce(ideas.promise);
    showWithLink();
    await press("Inspire me");
    await press("Leave");

    expect(button("Left")).toBeInTheDocument();
    await ideas.answer({ status: "error" });
  });

  it("are off while a book starts", async () => {
    const start = later<StartAnswer>();
    startStoryBook.mockReturnValueOnce(start.promise);
    show({ draft });
    await userEvent.click(startButton());

    expect(button("Inspire me")).toBeDisabled();
    expect(button("Esther")).toBeDisabled();
    await start.answer({ status: "error" });
    expect(button("Inspire me")).toBeEnabled();
  });
});

describe("the two boxes", () => {
  it("count near their limits", async () => {
    show({ draft });
    expect(ideaBox()).toHaveAttribute("maxlength", "2000");
    expect(planBox()).toHaveAttribute("maxlength", "1500");

    const fill = async (box: HTMLElement, length: number) => {
      await userEvent.clear(box);
      await userEvent.click(box);
      await userEvent.paste("a".repeat(length));
    };
    await fill(planBox(), 1299);
    expect(screen.queryByText("1,299 of 1,500")).not.toBeInTheDocument();
    await userEvent.type(planBox(), "a");
    expect(planBox()).toHaveAccessibleDescription(expect.stringContaining("1,300 of 1,500"));

    await fill(ideaBox(), 1799);
    expect(screen.queryByText("1,799 of 2,000")).not.toBeInTheDocument();
    await userEvent.type(ideaBox(), "a");
    expect(screen.getByText("1,800 of 2,000")).toBeInTheDocument();
  });

  it("does not take an empty plan", async () => {
    show({ draft });
    await userEvent.clear(planBox());

    await alertSaying("A story plan cannot be empty");
    expect(planBox()).toBeInvalid();
    expect(startButton()).toBeDisabled();
    expect(screen.queryByText("Write a story plan first")).not.toBeInTheDocument();
  });
});

describe("a saved draft", () => {
  it("opens as it was left", () => {
    show({ draft: { ...draft, otherVersion: { name: "NIV", bible: "King James Version" } } });

    expect(ideaBox()).toHaveValue("the lost sheep");
    expect(planBox()).toHaveValue("A shepherd counts his sheep.");
    for (const name of [/^3 to 5/, /^Medium/, "Flat pastel"]) {
      expect(button(name)).toHaveAttribute("aria-pressed", "true");
    }
    expect(styles().queryByText("Suggested")).not.toBeInTheDocument();
    expect(screen.getByText(/^You mentioned the NIV\./)).toBeInTheDocument();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it("keeps what is typed when a save draws the page again", async () => {
    const { rerender } = show();
    await userEvent.type(ideaBox(), "the lost sheep");
    await userEvent.click(writeButton());
    await screen.findByText("Saved");
    await userEvent.type(planBox(), " He finds it.");
    rerender(<CreateScreen draft={draft} costs={costs} jesus="face" stylePictures={{}} />);

    expect(planBox()).toHaveValue("A shepherd looks for one lost sheep. He finds it.");
  });

  it("says it is saving, then saved, when a box is left", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    show({ draft });
    await userEvent.type(planBox(), " One is lost.");
    await userEvent.tab();

    expect(announced()).toContain("Saving...");
    await save.answer({ status: "saved", bookId: id });
    expect(announced()).toContain("Saved");
  });

  it("says when it could not save, and tries again", async () => {
    saveDraft.mockResolvedValueOnce({ status: "error" });
    show({ draft });
    await press(/^Short/);
    await alertSaying("Could not save. Try again.");

    await press("Try again");
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ status: "gone" } as const, "This draft is gone.", "My books", "/books"],
    [{ status: "started", bookId: id } as const, "This book has already been started.", "Open the book", `/books/${id}`],
  ])("says when a save finds it $status", async (answer, words, link, href) => {
    saveDraft.mockResolvedValue(answer);
    show({ draft });
    await press(/^Short/);

    await alertSaying(words);
    expect(screen.getByRole("link", { name: link })).toHaveAttribute("href", href);
  });

  it("says when a save finds no passage", async () => {
    saveDraft.mockResolvedValue({ status: "no_passage" });
    show({ draft });
    await press(/^Short/);

    await alertSaying("We could not find a Bible passage for this idea. Try saying it another way.");
  });
});

/** A full load runs no cleanup, so what is kept is put back after the screen is taken away. */
function reload(opened: OpenDraft | null = draft) {
  const kept = Object.entries({ ...window.sessionStorage }) as [string, string][];
  cleanup();
  kept.forEach(([key, value]) => window.sessionStorage.setItem(key, value));
  show({ draft: opened });
}

describe("a reload of a draft with no plan showing", () => {
  const retype = async (idea: string) => {
    await userEvent.clear(ideaBox());
    await userEvent.type(ideaBox(), idea);
  };

  it("brings back a changed kind with the idea typed for it", async () => {
    show({ draft });
    await press(/^Character-building story/);
    await retype("a fox who shares");
    reload();

    expect(ideaBox()).toHaveValue("a fox who shares");
    expect(button(/^Character-building story/)).toHaveAttribute("aria-pressed", "true");
    noPlanBox();
    expect(saveDraft).not.toHaveBeenCalled();
    // And after a second one.
    reload();
    expect(ideaBox()).toHaveValue("a fox who shares");
  });

  it("brings back an idea typed while a plan was being written, beside the saved plan", async () => {
    writeStoryPlan.mockReturnValueOnce(new Promise(() => {}));
    show({ draft });
    await press("Try another version");
    await press("Replace it");
    await retype("the lost coin");
    reload();

    expect(ideaBox()).toHaveValue("the lost coin");
    expect(planBox()).toHaveValue("A shepherd counts his sheep.");
  });

  it("keeps the idea when the first save lands while another version is written", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    await ask(ready);
    writeStoryPlan.mockReturnValueOnce(new Promise(() => {}));
    await press("Try another version");
    await retype("the lost coin");
    await save.answer({ status: "saved", bookId: id });
    reload();

    expect(ideaBox()).toHaveValue("the lost coin");
  });

  it("forgets the words once a new plan is saved, and not before", async () => {
    const save = later<SaveAnswer>();
    show({ draft });
    await press(/^Character-building story/);
    await retype("a fox who shares");
    saveDraft.mockReturnValueOnce(save.promise);
    writeStoryPlan.mockResolvedValueOnce({ ...ready, scriptureRef: null, value: "sharing" });
    await userEvent.click(writeButton());
    expect(announced()).toContain("Saving...");
    expect(window.sessionStorage).toHaveLength(1);

    await save.answer({ status: "saved", bookId: id });
    expect(window.sessionStorage).toHaveLength(0);
  });
});

describe("Create my story book", () => {
  it("names its cost and the kind of credit, by the length", async () => {
    show({ draft });
    expect(startButton()).toHaveTextContent("Create my story book · 2 picture credits");

    await press(/^Short/);
    expect(startButton()).toHaveTextContent(/^Create my story book · 1 picture credit$/);
  });

  it("is off while its price is missing", async () => {
    show({ draft, costs: { ...costs, 10: null } });
    expect(startButton()).toBeDisabled();
    expect(startButton()).toHaveAccessibleDescription("Prices are not set up yet");

    await press(/^Short/);
    expect(startButton()).toBeEnabled();
  });

  it("starts once, however often it is pressed, and lets nothing change meanwhile", async () => {
    const start = later<StartAnswer>();
    startStoryBook.mockReturnValueOnce(start.promise);
    show({ draft });
    await userEvent.dblClick(startButton());
    await userEvent.click(startButton());

    expect(isOff(startButton())).toBe(true);
    expect(announced()).toContain("Starting your story book...");
    expect(planBox()).toBeDisabled();
    expect(ideaBox()).toBeDisabled();
    expect(button(/^Short/)).toBeDisabled();
    expect(startStoryBook).toHaveBeenCalledExactlyOnceWith({ bookId: id, choices: draft.choices });

    await start.answer({ status: "not_switched_on" });
    expect(isOff(startButton())).toBe(false);
    expect(planBox()).toBeEnabled();
  });

  it("does not hold up a link while it starts", async () => {
    const start = later<StartAnswer>();
    startStoryBook.mockReturnValueOnce(start.promise);
    showWithLink(draft);
    await userEvent.click(startButton());
    await press("Leave");

    expect(button("Left")).toBeInTheDocument();
    await start.answer({ status: "error" });
  });

  it("waits for the save on its way, and sends the last words", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    show({ draft });
    await userEvent.type(planBox(), " One is lost.");
    await userEvent.click(startButton());
    expect(startStoryBook).not.toHaveBeenCalled();

    await save.answer({ status: "saved", bookId: id });
    await waitFor(() => expect(startStoryBook).toHaveBeenCalledOnce());
    expect(startStoryBook.mock.calls[0]![0].choices.storyPlan).toBe("A shepherd counts his sheep. One is lost.");
  });

  it.each([
    [{ status: "not_switched_on" }, "Making books is not switched on here yet.", null],
    [{ status: "started", bookId: id }, "This book has already been started.", `/books/${id}`],
    [{ status: "gone" }, "This draft is gone.", "/books"],
    [{ status: "not_enough_credits" }, "You do not have enough picture credits.", null],
    [{ status: "changed" }, "This draft was changed somewhere else. Open it again from My books.", "/books"],
    [{ status: "no_price" }, "Prices are not set up yet", null],
    [{ status: "no_passage" }, "We could not find a Bible passage for this idea. Try saying it another way.", null],
    [{ status: "error" }, "Something went wrong. Try again.", null],
  ] as [StartAnswer, string, string | null][])("says why it was refused: %o", async (answer, words, href) => {
    startStoryBook.mockResolvedValue(answer);
    show({ draft });
    await userEvent.click(startButton());

    await alertSaying(words);
    const link = within(screen.getByRole("alert")).queryByRole("link");
    expect(link?.getAttribute("href") ?? null).toBe(href);
    expect(planBox()).toHaveValue("A shepherd counts his sheep.");
  });

  it("puts a refused plan's reason by the plan, until the plan is changed", async () => {
    startStoryBook.mockResolvedValue({ status: "declined", reason: "Too frightening." });
    show({ draft });
    await userEvent.click(startButton());

    const plan = within(screen.getByRole("region", { name: "Your story plan" }));
    const reason = await plan.findByRole("alert");
    expect(reason).toHaveTextContent("Too frightening.");
    expect(reason).toHaveFocus();

    await userEvent.type(planBox(), " Gently.");
    expect(screen.queryByText("Too frightening.")).not.toBeInTheDocument();
  });

  it("says so when no answer comes back, and goes on saving", async () => {
    startStoryBook.mockRejectedValue(new TypeError("Failed to fetch"));
    show({ draft });
    await userEvent.click(startButton());
    await alertSaying("Something went wrong. Try again.");

    await press(/^Short/);
    await waitFor(() => expect(saveDraft).toHaveBeenCalledOnce());
  });

  it.each([
    ["error", "Could not save. Try again."],
    ["no_passage", "We could not find a Bible passage for this idea. Try saying it another way."],
  ] as const)("does not start when the first save ends in %s, which the saved line alone says", async (status, words) => {
    saveDraft.mockResolvedValue({ status });
    await ask(ready);
    await alertSaying(words);
    await userEvent.click(startButton());

    await waitFor(() => expect(isOff(startButton())).toBe(false));
    expect(saveDraft.mock.calls.length).toBeGreaterThan(1);
    expect(screen.getAllByRole("alert").map((each) => each.textContent)).toEqual([words]);
    expect(startStoryBook).not.toHaveBeenCalled();
  });

  it("goes on saving after a refusal", async () => {
    startStoryBook.mockResolvedValue({ status: "not_switched_on" });
    show({ draft });
    await userEvent.click(startButton());
    await alertSaying("Making books is not switched on here yet.");

    await press(/^Short/);
    await waitFor(() =>
      expect(saveDraft).toHaveBeenCalledExactlyOnceWith({ bookId: id, choices: { ...draft.choices, pageCount: 6 } }),
    );
  });

  it("leaves the way to the book to Next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const caught = vi.fn();
    startStoryBook.mockImplementationOnce(async () => redirect(`/books/${id}`));
    render(
      <Boundary caught={caught}>
        <CreateScreen draft={draft} costs={costs} jesus="face" stylePictures={{}} />
      </Boundary>,
    );
    await userEvent.click(startButton());

    await waitFor(() => expect(caught).toHaveBeenCalledOnce());
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining(`/books/${id}`) });
    vi.restoreAllMocks();
  });
});

describe("the style tiles", () => {
  it("show a sample where there is one, and the stand-in where not", () => {
    show({ stylePictures: { "clay-3d": "/styles/clay-3d.webp" } });

    expect(button("Clay 3D").querySelector("img")).toHaveAttribute("src", "/styles/clay-3d.webp");
    expect(styles().getAllByRole("button").filter((tile) => tile.querySelector("img"))).toHaveLength(1);
  });
});

describe("the line on how Jesus is shown", () => {
  const settings = () => screen.getByRole("link", { name: "Change this in Settings." });
  /** The full loads the page began. jsdom cannot make one. */
  const loads: string[] = [];
  const onClick = (event: MouseEvent) => {
    if (!(event.target instanceof HTMLAnchorElement)) return;
    if (!event.defaultPrevented) loads.push(event.target.href);
    event.preventDefault();
  };
  beforeEach(() => {
    loads.length = 0;
    window.addEventListener("click", onClick);
  });
  afterEach(() => window.removeEventListener("click", onClick));
  const SETTINGS = new URL("/settings", window.location.href).href;
  /** What the browser asks before it leaves a page. */
  const asksBeforeLeaving = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

  it("stands by the picture styles of a Bible story only, and follows a change of the kind", async () => {
    show({ jesus: "no-face" });
    expect(styles().getByText(/^Jesus is shown without his face\./)).toBeInTheDocument();

    await press(/^Character-building story/);
    expect(screen.queryByText(/^Jesus is/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change this in Settings." })).not.toBeInTheDocument();

    await press(/^Bible story/);
    expect(settings()).toHaveAttribute("href", "/settings");
  });

  it("leaves at once when nothing waits, and an idea with no plan is there on coming back", async () => {
    show();
    await userEvent.type(ideaBox(), "the lost coin");
    await userEvent.click(settings());
    expect(loads).toEqual([SETTINGS]);
    expect(asksBeforeLeaving()).toBe(false);

    reload(null);
    expect(ideaBox()).toHaveValue("the lost coin");
    expect(button(/^Bible story/)).toHaveAttribute("aria-pressed", "true");
  });

  it("saves a change first, then leaves", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    show({ draft });
    await userEvent.type(planBox(), " One is lost.");
    await userEvent.click(settings());
    await userEvent.click(settings());
    expect(loads).toEqual([]);
    expect(announced()).toContain("Saving...");

    await save.answer({ status: "saved", bookId: id });
    await waitFor(() => expect(loads).toEqual([SETTINGS]));
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
      bookId: id,
      choices: { ...draft.choices, storyPlan: "A shepherd counts his sheep. One is lost." },
    });
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("saves also what was typed while a save was on its way", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    show({ draft });
    await press(/^Short/);
    await userEvent.type(planBox(), " One is lost.");
    await userEvent.click(settings());

    await save.answer({ status: "saved", bookId: id });
    await waitFor(() => expect(loads).toEqual([SETTINGS]));
    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(saveDraft.mock.lastCall![0].choices.storyPlan).toBe("A shepherd counts his sheep. One is lost.");
    expect(asksBeforeLeaving()).toBe(false);
  });

  it("waits until a new draft is named in the address, so that Back opens it", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    await ask(ready);
    await userEvent.click(settings());
    await save.answer({ status: "saved", bookId: id });

    await waitFor(() => expect(loads).toEqual([SETTINGS]));
    expect(window.location.search).toBe(`?book=${id}`);
  });

  it("leaves it to the browser to ask when the change could not be saved", async () => {
    saveDraft.mockResolvedValue({ status: "error" });
    show({ draft });
    await userEvent.type(planBox(), " One is lost.");
    await userEvent.click(settings());

    await waitFor(() => expect(loads).toEqual([SETTINGS]));
    expect(asksBeforeLeaving()).toBe(true);
    // Who stays can go on: the saving is not held.
    await alertSaying("Could not save. Try again.");
    saveDraft.mockResolvedValue({ status: "saved", bookId: id });
    await press("Try again");
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("does not hold a press that opens another tab", async () => {
    saveDraft.mockReturnValueOnce(new Promise(() => {}));
    show({ draft });
    await press(/^Short/);
    fireEvent.click(settings(), { ctrlKey: true });

    expect(loads).toEqual([SETTINGS]);
  });

  it("stays when the line went away while it saved", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    show({ draft });
    await press(/^Short/);
    await userEvent.click(settings());
    await press(/^Character-building story/);
    await save.answer({ status: "saved", bookId: id });

    expect(loads).toEqual([]);
  });

  it("stays when the book is started while it saved", async () => {
    const save = later<SaveAnswer>();
    saveDraft.mockReturnValueOnce(save.promise);
    startStoryBook.mockReturnValueOnce(new Promise(() => {}));
    show({ draft });
    await press(/^Short/);
    await userEvent.click(settings());
    await userEvent.click(startButton());
    await save.answer({ status: "saved", bookId: id });

    await waitFor(() => expect(startStoryBook).toHaveBeenCalledTimes(1));
    expect(loads).toEqual([]);
  });
});
