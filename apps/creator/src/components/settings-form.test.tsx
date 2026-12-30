/** @vitest-environment jsdom */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { JESUS_CHOICES } from "@/lib/setting-choices";
import { SettingsForm } from "./settings-form";

const saveSetting = vi.fn();
vi.mock("@/server/settings-actions", () => ({ saveSetting: (change: unknown) => saveSetting(change) }));

const voices = [
  { id: "a", name: "Voice A", description: "Calm" },
  { id: "b", name: "Voice B", description: "Clear" },
];

const show = (settings = {}) =>
  render(<SettingsForm settings={accountSettingsSchema.parse(settings)} voices={voices} jesusChoices={JESUS_CHOICES} />);
const section = (name: string) => within(screen.getByRole("region", { name }));
const movement = () => screen.getByRole("switch", { name: "Gentle movement in pictures" });
const sounds = () => screen.getByRole("switch", { name: "Sounds when tapping" });
const select = () => screen.getByRole("combobox", { name: "Translation" });
const FAILED = "We could not save that.";

/** Answers the presses in the order the test chooses. */
function held() {
  const answers: ((result: { status: "saved" | "error" }) => void)[] = [];
  saveSetting.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  return (index: number, status: "saved" | "error") => act(async () => answers[index]!({ status }));
}

beforeEach(() => {
  saveSetting.mockReset().mockResolvedValue({ status: "saved" });
});
afterEach(cleanup);

describe("Language", () => {
  it("has English chosen, and the two to come cannot be pressed", async () => {
    show();
    const language = section("Language");

    expect(language.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    for (const name of ["Tagalog", "Cebuano"]) {
      const button = language.getByRole("button", { name: `${name} Coming later` });
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("aria-pressed", "false");
    }

    await userEvent.click(language.getByRole("button", { name: "English" }));
    expect(saveSetting).not.toHaveBeenCalled();
  });
});

describe("each control saves its one field", () => {
  it.each([
    ["Gentle movement in pictures", "movement", false],
    ["Sounds when tapping", "tapSounds", false],
    ["Turn the page by itself after reading", "autoPageTurn", true],
  ])("the switch %s", async (name, field, value) => {
    show();
    await userEvent.click(screen.getByRole("switch", { name }));

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith({ field, value });
    expect(screen.getByRole("switch", { name })).toHaveAttribute("aria-checked", String(value));
    expect(section("Read mode").getByRole("status")).toHaveTextContent("Saved");
    expect(section("Bible verses").getByRole("status")).toBeEmptyDOMElement();
  });

  it("the translation, with its note", async () => {
    show();
    expect(select()).toHaveAccessibleDescription(
      "Used for new books. A book keeps the translation it was made with. Other versions need their publisher's permission, so they are not offered here.",
    );
    expect(within(select()).getAllByRole("option").map((each) => each.textContent)).toEqual([
      "World English Bible",
      "King James Version",
    ]);

    await userEvent.selectOptions(select(), "King James Version");

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith({ field: "translation", value: "kjv" });
    expect(select()).toHaveValue("kjv");
    expect(section("Bible verses").getByRole("status")).toHaveTextContent("Saved");
  });

  it.each([
    ["Read-aloud voice", "Voice B Clear", "voiceId", "b"],
    ["Pictures of Jesus", /^Without his face/, "jesusDepiction", "no-face"],
    ["Pictures of Jesus", /^Not drawn/, "jesusDepiction", "not-drawn"],
  ])("a choice under %s", async (heading, name, field, value) => {
    show();
    const choice = section(heading).getByRole("button", { name });
    expect(choice).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(choice);

    expect(saveSetting).toHaveBeenCalledExactlyOnceWith({ field, value });
    expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(section(heading).getByRole("status")).toHaveTextContent("Saved");
  });

  it("a choice already made is not saved again", async () => {
    show({ voiceId: "a" });
    await userEvent.click(section("Read-aloud voice").getByRole("button", { name: "Voice A Calm" }));

    expect(saveSetting).not.toHaveBeenCalled();
  });
});

describe("Pictures of Jesus", () => {
  const cards = () => section("Pictures of Jesus").getAllByRole("button");
  const pressed = () => cards().filter((card) => card.getAttribute("aria-pressed") === "true").map((card) => card.textContent);

  it("has the three choices, each with its sentence, and says what a change does", () => {
    show();

    expect(cards().map((card) => card.textContent)).toEqual([
      expect.stringMatching(/^With a kind face [^.]+\.$/),
      expect.stringMatching(/^Without his face [^.]+\.$/),
      expect.stringMatching(/^Not drawn [^.]+\.$/),
    ]);
    expect(section("Pictures of Jesus").getByText(/A change works on new pictures\./)).toBeInTheDocument();
  });

  it("shows a kind face as chosen when nothing is, and saves nothing for it", async () => {
    show({ jesusDepiction: null });
    expect(pressed()).toEqual([expect.stringMatching(/^With a kind face/)]);

    await userEvent.click(cards()[0]!);
    expect(saveSetting).not.toHaveBeenCalled();
  });

  it("shows only the saved choice as chosen, and can go back to a kind face", async () => {
    show({ jesusDepiction: "not-drawn" });
    expect(pressed()).toEqual([expect.stringMatching(/^Not drawn/)]);

    await userEvent.click(cards()[0]!);
    expect(saveSetting).toHaveBeenCalledExactlyOnceWith({ field: "jesusDepiction", value: "face" });
    expect(pressed()).toEqual([expect.stringMatching(/^With a kind face/)]);
  });
});

describe("while it saves, and when it cannot", () => {
  it("shows the new choice at once, and Saved only when it is", async () => {
    const answer = held();
    show();
    await userEvent.click(movement());

    expect(movement()).not.toBeChecked();
    expect(section("Read mode").getByRole("status")).toBeEmptyDOMElement();

    await answer(0, "saved");
    expect(section("Read mode").getByRole("status")).toHaveTextContent("Saved");
  });

  it("puts the control back, and Try again sends the same change", async () => {
    saveSetting.mockResolvedValueOnce({ status: "error" });
    show();
    await userEvent.click(movement());

    expect(movement()).toBeChecked();
    expect(section("Read mode").getByRole("alert")).toHaveTextContent(FAILED);
    expect(section("Read mode").getByRole("status")).toBeEmptyDOMElement();

    await userEvent.click(section("Read mode").getByRole("button", { name: "Try again" }));

    expect(saveSetting.mock.calls).toEqual([[{ field: "movement", value: false }], [{ field: "movement", value: false }]]);
    expect(movement()).not.toBeChecked();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(section("Read mode").getByRole("status")).toHaveTextContent("Saved");
    // The button that had it is gone.
    expect(screen.getByRole("heading", { name: "Read mode" })).toHaveFocus();
  });

  it("does the same when no answer comes back at all", async () => {
    saveSetting.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    show();
    await userEvent.selectOptions(select(), "kjv");

    expect(select()).toHaveValue("web");
    expect(section("Bible verses").getByRole("alert")).toHaveTextContent(FAILED);
  });

  it("puts back only the switch that failed, and keeps saying so when the other is saved", async () => {
    const answer = held();
    show();
    await userEvent.click(movement());
    await userEvent.click(sounds());

    await answer(0, "error");
    await answer(1, "saved");

    expect(movement()).toBeChecked();
    expect(sounds()).not.toBeChecked();
    expect(section("Read mode").getByRole("alert")).toHaveTextContent(FAILED);
    expect(section("Read mode").getByRole("status")).toBeEmptyDOMElement();
  });

  it("a late failure does not undo a newer press of the same switch", async () => {
    const answer = held();
    show();
    await userEvent.click(movement());
    await userEvent.click(movement());
    await userEvent.click(movement());

    await answer(0, "error");
    expect(movement()).not.toBeChecked();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await answer(1, "saved");
    await answer(2, "error");
    // Back to the last one that was saved.
    expect(movement()).toBeChecked();
    expect(section("Read mode").getByRole("alert")).toBeInTheDocument();
  });
});
