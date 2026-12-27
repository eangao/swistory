/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CHURCH_MAX } from "@swistory/shared/db/account-settings";
import type { SettingAnswer } from "@/server/settings-actions";
import { ChurchSetting } from "./church-setting";

const saveSetting = vi.fn();
vi.mock("@/server/settings-actions", () => ({ saveSetting: (change: unknown) => saveSetting(change) }));

const TITLE = "Our church or tradition";
const SHARED = "Shared by all churches";
const PROTESTANT = "Protestant and Evangelical";
const ANOTHER = "Another church";
const FAILED = "We could not save that.";
const REASON = "Please type only a name.";

const show = (church: string | null = null) => render(<ChurchSetting church={church} />);
const card = (name: string) => screen.getByRole("button", { name });
const pressed = () =>
  within(screen.getByRole("group", { name: TITLE }))
    .getAllByRole("button")
    .filter((each) => each.getAttribute("aria-pressed") === "true")
    .map((each) => each.textContent.trim());
const box = () => screen.getByRole("textbox", { name: "The name of your church" });
const noBox = () => expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
const isSaid = (words: string) => screen.queryAllByRole("status").some((each) => each.textContent === words);
const church = (value: string | null) => ({ field: "church", value });

/** Answers the saves in the order the test chooses. */
function held() {
  const answers: ((answer: SettingAnswer) => void)[] = [];
  saveSetting.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  return (index: number, answer: SettingAnswer) => act(async () => answers[index]!(answer));
}

async function typeAndSave(words: string) {
  await userEvent.click(card(ANOTHER));
  await userEvent.type(box(), words);
  await userEvent.click(card("Save"));
}

beforeEach(() => {
  saveSetting.mockReset().mockResolvedValue({ status: "saved" });
});
afterEach(cleanup);

describe("what is saved", () => {
  it.each([
    [null, SHARED],
    ["Catholic", "Catholic"],
    [PROTESTANT, PROTESTANT],
  ])("%s has its card pressed, and no box", (saved, name) => {
    show(saved);

    expect(pressed()).toEqual([name]);
    noBox();
  });

  it("a typed church is in the box, which takes no focus", () => {
    show("Seventh-day Adventist");

    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("Seventh-day Adventist");
    expect(document.body).toHaveFocus();
  });
});

describe("a church offered by name", () => {
  it.each([
    ["Catholic", SHARED, null],
    [null, "Catholic", "Catholic"],
    ["Seventh-day Adventist", PROTESTANT, PROTESTANT],
  ])("from %s to %s is saved at once", async (before, name, value) => {
    const answer = held();
    show(before);
    await userEvent.click(card(name));

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith(church(value));
    expect(pressed()).toEqual([name]);
    expect(isSaid("Saved")).toBe(false);

    await answer(0, { status: "saved" });
    expect(pressed()).toEqual([name]);
    expect(isSaid("Saved")).toBe(true);
    noBox();
  });

  it("the pressed card saves nothing", async () => {
    show("Catholic");
    await userEvent.click(card("Catholic"));

    expect(saveSetting).not.toHaveBeenCalled();
  });

  it("goes back to what is saved when it fails, and Try again sends it again", async () => {
    saveSetting.mockResolvedValueOnce({ status: "error" });
    show("Seventh-day Adventist");
    await userEvent.click(card("Catholic"));

    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("Seventh-day Adventist");
    // The box came back by itself, so it leaves focus where it was.
    expect(card("Catholic")).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);

    await userEvent.click(card("Try again"));

    expect(saveSetting.mock.calls).toEqual([[church("Catholic")], [church("Catholic")]]);
    expect(pressed()).toEqual(["Catholic"]);
    expect(isSaid("Saved")).toBe(true);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: TITLE })).toHaveFocus();
  });
});

describe("another church", () => {
  it("opens an empty box with focus in it, and saves nothing yet", async () => {
    show();
    await userEvent.click(card(ANOTHER));

    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("");
    expect(box()).toHaveFocus();
    expect(saveSetting).not.toHaveBeenCalled();
  });

  it.each([
    ["Save", () => userEvent.click(card("Save"))],
    ["Enter", () => userEvent.keyboard("{Enter}")],
  ])("%s sends the words without the spaces around them", async (_, send) => {
    show();
    await userEvent.click(card(ANOTHER));
    await userEvent.type(box(), "  Iglesia ni Cristo ");
    await send();

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith(church("Iglesia ni Cristo"));
    expect(pressed()).toEqual([ANOTHER]);
    expect(isSaid("Saved")).toBe(true);
    expect(document.body).not.toHaveFocus();
  });

  it("says it is checking, takes no second send or change meanwhile, and keeps focus on the button", async () => {
    const answer = held();
    show();
    await typeAndSave("Lutheran");

    expect(isSaid("Checking…")).toBe(true);
    const button = card("Checking…");
    expect(button).toHaveFocus();
    await userEvent.click(button);
    await userEvent.type(box(), "x{Enter}");
    expect(box()).toHaveValue("Lutheran");
    expect(saveSetting).toHaveBeenCalledOnce();

    button.focus();
    await answer(0, { status: "saved" });
    expect(card("Save")).toHaveFocus();
    expect(isSaid("Checking…")).toBe(false);
  });

  it("typing a church that has its own card leaves the box, and focus, where they are", async () => {
    show("Lutheran");
    await userEvent.clear(box());
    await userEvent.type(box(), "Catholic{Enter}");

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith(church("Catholic"));
    expect(isSaid("Saved")).toBe(true);
    expect(box()).toHaveFocus();
  });

  it("no longer says Saved once the words change", async () => {
    show();
    await typeAndSave("Lutheran");
    await userEvent.type(box(), "s");

    expect(isSaid("Saved")).toBe(false);
  });

  it("an empty box sends nothing, and says so beside it", async () => {
    show();
    await userEvent.click(card(ANOTHER));
    await userEvent.type(box(), "   {Enter}");

    expect(saveSetting).not.toHaveBeenCalled();
    expect(box()).toBeInvalid();
    expect(box()).toHaveAccessibleDescription("Type the name of your church.");
    expect(box()).toHaveFocus();

    await userEvent.type(box(), "L");
    expect(box()).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("takes no more characters than a church may have", async () => {
    show();
    await userEvent.click(card(ANOTHER));
    await userEvent.click(box());
    await userEvent.paste("a".repeat(CHURCH_MAX + 5));

    expect(box()).toHaveValue("a".repeat(CHURCH_MAX));
  });

  it("a refusal gives its reason at the box and keeps the words, and the old church is still the saved one", async () => {
    saveSetting.mockResolvedValueOnce({ status: "refused", reason: REASON }).mockResolvedValueOnce({ status: "error" });
    show("Catholic");
    await typeAndSave("a monster");

    expect(screen.getByRole("alert")).toHaveTextContent(REASON);
    expect(box()).toHaveAccessibleDescription(REASON);
    expect(box()).toHaveValue("a monster");
    expect(pressed()).toEqual([ANOTHER]);
    expect(isSaid("Saved")).toBe(false);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    // A card that fails goes back to what is saved: not to the refused words.
    await userEvent.click(card(PROTESTANT));
    expect(pressed()).toEqual(["Catholic"]);
  });

  it("after refused words and a card that fails, the box has the saved church again", async () => {
    saveSetting.mockResolvedValueOnce({ status: "refused", reason: REASON }).mockResolvedValueOnce({ status: "error" });
    show("Lutheran");
    await userEvent.clear(box());
    await userEvent.type(box(), "a monster{Enter}");
    expect(box()).toHaveValue("a monster");

    await userEvent.click(card("Catholic"));

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("Lutheran");
  });

  it.each([
    ["the save fails", () => saveSetting.mockResolvedValueOnce({ status: "error" })],
    ["no answer comes", () => saveSetting.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
  ])("when %s, the words stay and Try again sends them again", async (_, fail) => {
    fail();
    show();
    await typeAndSave("Lutheran");

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(box()).toHaveValue("Lutheran");
    expect(pressed()).toEqual([ANOTHER]);

    await userEvent.click(card("Try again"));

    expect(saveSetting.mock.calls).toEqual([[church("Lutheran")], [church("Lutheran")]]);
    expect(isSaid("Saved")).toBe(true);
    expect(box()).toHaveValue("Lutheran");
    expect(screen.getByRole("heading", { name: TITLE })).toHaveFocus();
  });
});

describe("a second press while one waits", () => {
  it("only the last answer is shown", async () => {
    const answer = held();
    show();
    await typeAndSave("a monster");
    await userEvent.click(card("Catholic"));

    await answer(0, { status: "refused", reason: REASON });
    expect(pressed()).toEqual(["Catholic"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(isSaid("Saved")).toBe(false);

    await answer(1, { status: "saved" });
    expect(pressed()).toEqual(["Catholic"]);
    expect(isSaid("Saved")).toBe(true);
  });

  it("a last one that fails goes back to the one saved before it", async () => {
    const answer = held();
    show();
    await userEvent.click(card("Catholic"));
    await userEvent.click(card(PROTESTANT));

    await answer(0, { status: "saved" });
    expect(pressed()).toEqual([PROTESTANT]);
    await answer(1, { status: "error" });
    expect(pressed()).toEqual(["Catholic"]);
  });

  it("a card that fails goes back to typed words that were saved while it waited", async () => {
    const answer = held();
    show("Lutheran");
    await userEvent.clear(box());
    await userEvent.type(box(), "Methodist{Enter}");
    await userEvent.click(card("Catholic"));

    await answer(0, { status: "saved" });
    await answer(1, { status: "error" });
    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("Methodist");
  });

  it("an answer that comes after the box was opened says nothing, and leaves the box open", async () => {
    const answer = held();
    show();
    await userEvent.click(card("Catholic"));
    await userEvent.click(card(ANOTHER));
    await userEvent.type(box(), "Luth");
    await answer(0, { status: "saved" });

    expect(pressed()).toEqual([ANOTHER]);
    expect(box()).toHaveValue("Luth");
    expect(box()).toHaveFocus();
    expect(isSaid("Saved")).toBe(false);
  });
});
