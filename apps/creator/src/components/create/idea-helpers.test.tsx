/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { AgeBand, StoryKind } from "@swistory/shared/db/values";
import type { Chips } from "@/lib/idea-choices";
import type { IdeaAnswer, IdeasAnswer } from "@/server/create-actions";
import { IdeaHelpers } from "./idea-helpers";

type Asked = { kind: StoryKind; ageBand: AgeBand };
const suggestIdeas = vi.fn<(input: Asked) => Promise<IdeasAnswer>>();
const writeIdeaFromChips = vi.fn<(input: Asked & { chips: Chips }) => Promise<IdeaAnswer>>();
vi.mock("@/server/create-actions", () => ({
  suggestIdeas: (input: never) => suggestIdeas(input),
  writeIdeaFromChips: (input: never) => writeIdeaFromChips(input),
}));

const three = ["A donkey shares his hay.", "David minds the sheep.", "A girl tells the truth."];
const written = "A brave girl named Esther speaks up.";
const onFill = vi.fn<(idea: string) => void>();

/** Stands for the screen: the kind and the idea are its own. */
function Screen({ words }: { words: string }) {
  const [kind, setKind] = useState<StoryKind>("bible");
  const [idea, setIdea] = useState(words);
  return (
    <>
      <button type="button" onClick={() => setKind(kind === "bible" ? "character" : "bible")}>
        Other kind
      </button>
      <input aria-label="Idea" value={idea} onChange={(event) => setIdea(event.target.value)} />
      <IdeaHelpers
        kind={kind}
        ageBand="6-8"
        idea={idea}
        onFill={(filled) => {
          onFill(filled);
          setIdea(filled);
        }}
      />
    </>
  );
}

const show = (words = "") => render(<Screen words={words} />);
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const writeButton = () => button("Write the idea for me");
const ideaBox = () => screen.getByRole("textbox", { name: "Idea" });
const groups = () => screen.getAllByRole("group").map((group) => document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent);
const announced = () => screen.getAllByRole("status").map((each) => each.textContent).join(" ");
const isOff = (element: HTMLElement) =>
  (element as HTMLButtonElement).disabled || element.getAttribute("aria-disabled") === "true";
const noQuestion = () => {
  expect(screen.queryByText("Replace your idea?")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Replace it" })).not.toBeInTheDocument();
};
/** An answer that comes when the test says so. */
function later<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer: (value: T) => act(async () => answer(value)) };
}

beforeEach(() => {
  suggestIdeas.mockReset().mockResolvedValue({ status: "ready", ideas: three });
  writeIdeaFromChips.mockReset().mockResolvedValue({ status: "ready", idea: written });
  onFill.mockReset();
});
afterEach(cleanup);

describe("the helpers on a phone", () => {
  it("are closed until asked for, and always open on a desktop", async () => {
    show();
    const opener = button("Help me write an idea");
    const panel = document.getElementById(opener.getAttribute("aria-controls")!)!;
    expect(opener).toHaveClass("lg:hidden");
    expect(opener).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveClass("hidden", "lg:flex");
    expect(within(panel).getByRole("heading", { name: "Help me write an idea" })).toBeInTheDocument();

    await userEvent.click(opener);
    expect(opener).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveClass("hidden");
    expect(panel).toHaveClass("flex");

    await userEvent.click(opener);
    expect(opener).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveClass("hidden");
  });

  it("ask for nothing by themselves, since a call costs money", async () => {
    show();
    await press("Help me write an idea");

    expect(suggestIdeas).not.toHaveBeenCalled();
    expect(writeIdeaFromChips).not.toHaveBeenCalled();
  });
});

describe("the chips", () => {
  it("go by the kind of story", async () => {
    show();
    expect(groups()).toEqual(["A Bible character", "Teach a value"]);

    await press("Other kind");
    expect(groups()).toEqual(["Teach a value", "Main character", "Place"]);
  });

  it("take one a group: a tap chooses, and another tap clears", async () => {
    show();
    await press("Esther");
    await press("Courage");
    await press("David");
    expect(button("David")).toHaveAttribute("aria-pressed", "true");
    expect(button("Esther")).toHaveAttribute("aria-pressed", "false");
    expect(button("Courage")).toHaveAttribute("aria-pressed", "true");

    await press("David");
    expect(button("David")).toHaveAttribute("aria-pressed", "false");
    expect(button("Courage")).toHaveAttribute("aria-pressed", "true");
  });

  it("write an idea once one is chosen", async () => {
    show();
    expect(writeButton()).toBeDisabled();
    await press("Esther");
    await press("Courage");
    await press("Courage");
    await userEvent.click(writeButton());

    expect(writeIdeaFromChips).toHaveBeenCalledExactlyOnceWith({
      kind: "bible",
      ageBand: "6-8",
      chips: { bibleCharacter: "Esther" },
    });
    expect(onFill).toHaveBeenCalledExactlyOnceWith(written);
    noQuestion();

    await press("Esther");
    expect(writeButton()).toBeDisabled();
  });

  it("of a group that is no longer shown are dropped with a change of kind", async () => {
    show();
    await press("Esther");
    await press("Courage");
    await press("Other kind");
    expect(button("Courage")).toHaveAttribute("aria-pressed", "true");

    await press("Other kind");
    expect(button("Esther")).toHaveAttribute("aria-pressed", "false");
    expect(button("Courage")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Inspire me", () => {
  it("gives three ideas, then offers three new ones", async () => {
    show();
    await press("Inspire me");
    expect(suggestIdeas).toHaveBeenCalledExactlyOnceWith({ kind: "bible", ageBand: "6-8" });
    for (const idea of three) expect(button(idea)).toBeInTheDocument();
    expect(announced()).toContain("Your ideas are ready");
    expect(button("Three new ideas")).toHaveFocus();
    expect(onFill).not.toHaveBeenCalled();

    suggestIdeas.mockResolvedValueOnce({ status: "ready", ideas: ["One", "Two", "Three"] });
    await press("Three new ideas");
    expect(button("Two")).toBeInTheDocument();
    expect(screen.queryByText(three[0]!)).not.toBeInTheDocument();
  });

  it("fills an empty box with the idea tapped", async () => {
    show("  ");
    await press("Inspire me");
    await press(three[1]!);

    expect(onFill).toHaveBeenCalledExactlyOnceWith(three[1]);
    noQuestion();
  });

  it("drops its ideas with a change of kind", async () => {
    show("mine");
    await press("Inspire me");
    await press(three[0]!);
    await press("Other kind");

    expect(button("Inspire me")).toBeInTheDocument();
    expect(screen.queryByText(three[0]!)).not.toBeInTheDocument();
    noQuestion();
  });
});

describe("a box that has words", () => {
  it("is asked about before it is replaced", async () => {
    show("mine");
    await press("Inspire me");
    await press(three[0]!);
    expect(announced()).toContain("Replace your idea?");
    expect(announced()).toContain(three[0]);
    expect(onFill).not.toHaveBeenCalled();

    await press("Replace it");
    expect(onFill).toHaveBeenCalledExactlyOnceWith(three[0]);
    noQuestion();
  });

  it("can stay as it is, and the focus goes back to what was pressed", async () => {
    show("mine");
    await press("Esther");
    await userEvent.click(writeButton());
    expect(announced()).toContain(written);
    await press("Keep mine");

    expect(onFill).not.toHaveBeenCalled();
    expect(ideaBox()).toHaveValue("mine");
    noQuestion();
    expect(writeButton()).toHaveFocus();
  });

  it("is asked about when the words came while the idea was written", async () => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    show();
    await press("Esther");
    await userEvent.click(writeButton());
    await userEvent.type(ideaBox(), "mine");
    await idea.answer({ status: "ready", idea: written });

    expect(onFill).not.toHaveBeenCalled();
    expect(announced()).toContain("Replace your idea?");
  });

  it("is not asked about when the words went while the idea was written", async () => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    show("mine");
    await press("Esther");
    await userEvent.click(writeButton());
    await userEvent.clear(ideaBox());
    await idea.answer({ status: "ready", idea: written });

    expect(onFill).toHaveBeenCalledExactlyOnceWith(written);
    noQuestion();
  });

  it("is not asked about for the idea it already holds", async () => {
    show(three[0]);
    await press("Inspire me");
    await press(three[0]!);

    noQuestion();
  });

  it("has a region for the question on the page before it is asked, also when the panel is closed", async () => {
    show("mine");
    await press("Inspire me");
    const region = screen.getByRole("status");
    expect(region.closest("section")).toBeNull();
    await press(three[0]!);

    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(`Replace your idea? ${three[0]}`);
    await press("Keep mine");
    expect(region).toBeEmptyDOMElement();
  });
});

describe("while a helper works", () => {
  it.each([
    ["Write the idea for me", "Writing your idea...", writeIdeaFromChips],
    ["Inspire me", "Finding three ideas...", suggestIdeas],
  ])("%s says so, and both buttons are off", async (name, words, action) => {
    const answer = later<never>();
    action.mockReturnValueOnce(answer.promise);
    show();
    await press("Esther");
    await userEvent.dblClick(button(name));

    expect(announced()).toContain(words);
    expect(isOff(writeButton())).toBe(true);
    expect(isOff(button("Inspire me"))).toBe(true);
    expect(button(name)).toHaveFocus();
    expect(action).toHaveBeenCalledOnce();

    await answer.answer({ status: "error" } as never);
    expect(announced()).not.toContain(words);
    expect(isOff(writeButton())).toBe(false);
    expect(isOff(button("Inspire me"))).toBe(false);
  });

  it("drops an answer for a kind that was changed, also when it was changed back", async () => {
    const idea = later<IdeaAnswer>();
    const ideas = later<IdeasAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    suggestIdeas.mockReturnValueOnce(ideas.promise);
    show();
    await press("Courage");
    await userEvent.click(writeButton());
    await press("Other kind");
    expect(announced()).not.toContain("Writing your idea...");
    expect(isOff(writeButton())).toBe(false);
    await press("Inspire me");
    await press("Other kind");
    await idea.answer({ status: "ready", idea: written });
    await ideas.answer({ status: "ready", ideas: three });

    expect(onFill).not.toHaveBeenCalled();
    noQuestion();
    expect(button("Inspire me")).toBeInTheDocument();
    expect(screen.queryByText(three[0]!)).not.toBeInTheDocument();
  });

  it("takes no harm from an answer after the page was left", async () => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    const { unmount } = show();
    await press("Esther");
    await userEvent.click(writeButton());
    unmount();
    await idea.answer({ status: "ready", idea: written });

    expect(onFill).not.toHaveBeenCalled();
  });
});

describe("a panel closed on a phone while a helper works", () => {
  it.each<[string, IdeaAnswer]>([
    ["a question", { status: "ready", idea: written }],
    ["a failure", { status: "error" }],
  ])("opens again for %s", async (_, given) => {
    const idea = later<IdeaAnswer>();
    writeIdeaFromChips.mockReturnValueOnce(idea.promise);
    show("mine");
    await press("Help me write an idea");
    await press("Esther");
    await userEvent.click(writeButton());
    await press("Help me write an idea");
    expect(button("Help me write an idea")).toHaveAttribute("aria-expanded", "false");
    await idea.answer(given);

    expect(button("Help me write an idea")).toHaveAttribute("aria-expanded", "true");
  });
});

describe("a helper that fails", () => {
  it.each([
    ["Write the idea for me", writeIdeaFromChips],
    ["Inspire me", suggestIdeas],
  ])("%s says so, and can be pressed again", async (name, action) => {
    show();
    await press("Esther");
    action.mockResolvedValueOnce({ status: "error" });
    await press(name);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");

    action.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await press(name);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");

    await press(name);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the ideas it had", async () => {
    show();
    await press("Inspire me");
    suggestIdeas.mockResolvedValueOnce({ status: "error" });
    await press("Three new ideas");

    expect(button(three[0]!)).toBeInTheDocument();
  });
});
