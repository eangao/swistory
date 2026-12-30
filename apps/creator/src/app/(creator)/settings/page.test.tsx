/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import type { Choice, JESUS_CHOICES } from "@/lib/setting-choices";
import SettingsPage, { maxDuration } from "./page";

const lists = vi.hoisted(() => ({ VOICE_CHOICES: [] as Choice[], JESUS_CHOICES: [] as (typeof JESUS_CHOICES)[number][] }));
const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/settings-actions", () => ({ saveSetting: vi.fn() }));
vi.mock("@/server/delete-account-actions", () => ({ deleteAccount: vi.fn(), signInAgain: vi.fn() }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}) }));
vi.mock("@/lib/setting-choices", () => lists);

const account = (settings = {}) =>
  requireAccount.mockResolvedValue({ email: "parent@example.com", settings, pictureCredits: 3, videoCredits: 0 });
const show = async () => render(await SettingsPage());
const sections = () => screen.getAllByRole("heading", { level: 2 }).map((each) => each.textContent);

beforeEach(() => {
  account();
  lists.VOICE_CHOICES = [];
  lists.JESUS_CHOICES = [];
});
afterEach(cleanup);

describe("Settings", () => {
  it("has a section each, and none for a list that is still empty", async () => {
    await show();

    expect(sections()).toEqual(["Language", "Bible verses", "Read mode", "Our church or tradition", "Account"]);
  });

  it("shows the voice and the pictures of Jesus once their lists have choices", async () => {
    lists.VOICE_CHOICES = [{ id: "a", name: "Voice A", description: "Calm" }];
    lists.JESUS_CHOICES = [{ id: "no-face", name: "Without his face", description: "Seen from behind" }];
    await show();

    expect(sections()).toEqual([
      "Language",
      "Read-aloud voice",
      "Bible verses",
      "Pictures of Jesus",
      "Read mode",
      "Our church or tradition",
      "Account",
    ]);
  });

  it("reads an empty column as the defaults", async () => {
    await show();

    expect(screen.getByRole("combobox", { name: "Translation" })).toHaveValue("web");
    expect(screen.getAllByRole("switch").map((each) => each.getAttribute("aria-checked"))).toEqual(["true", "true", "false"]);
  });

  it("shows what was saved", async () => {
    account({ translation: "kjv", movement: false, autoPageTurn: true });
    await show();

    expect(screen.getByRole("combobox", { name: "Translation" })).toHaveValue("kjv");
    expect(screen.getAllByRole("switch").map((each) => each.getAttribute("aria-checked"))).toEqual(["false", "true", "true"]);
  });

  it("shows the account's church", async () => {
    account({ church: "Seventh-day Adventist" });
    await show();

    const section = within(screen.getByRole("region", { name: "Our church or tradition" }));
    expect(
      section.getByText("Stories follow what your church teaches. Bible stories are always told as the Bible tells them."),
    ).toBeInTheDocument();
    expect(section.getByRole("textbox", { name: "The name of your church" })).toHaveValue("Seventh-day Adventist");
  });

  it("has time for its actions", () => {
    expect(maxDuration).toBe(60);
  });

  it("says who is signed in, with the ways out", async () => {
    await show();

    const section = within(screen.getByRole("region", { name: "Account" }));
    expect(section.getByText("Signed in as parent@example.com.")).toBeInTheDocument();
    expect(section.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(section.getByRole("button", { name: "Delete my account and books" })).toBeInTheDocument();
  });
});
