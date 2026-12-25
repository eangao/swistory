/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ProviderEnv } from "@swistory/shared/env";
import { CreatorShell } from "./creator-shell";
import type { Step } from "./steps";

const signOut = vi.fn();
let providers: ProviderEnv;
vi.mock("@/server/session-actions", () => ({ signOut: () => signOut() }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => providers }));

afterEach(cleanup);
beforeEach(() => {
  signOut.mockReset();
  providers = {};
});

const show = (step?: Step, account = { pictureCredits: 12, videoCredits: 0 }) =>
  render(
    <CreatorShell account={account} step={step}>
      <h1>Inside</h1>
    </CreatorShell>,
  );
const header = () => within(screen.getByRole("banner"));

describe("the header", () => {
  it("has the wordmark, which goes to My books, above the page", () => {
    show();

    expect(header().getByRole("link", { name: "swiStories" })).toHaveAttribute("href", "/books");
    expect(within(screen.getByRole("main")).getByRole("heading", { name: "Inside" })).toBeInTheDocument();
  });

  it("names both balances from the account in full, and links neither", () => {
    show();

    for (const name of ["12 picture credits", "0 video credits"]) {
      expect(header().getByText(name).closest("a")).toBeNull();
    }
    expect(header().queryByRole("link", { name: /credits/i })).not.toBeInTheDocument();
  });

  it("says one credit, not one credits", () => {
    show(undefined, { pictureCredits: 1, videoCredits: 1 });

    expect(header().getByText("1 picture credit")).toBeInTheDocument();
    expect(header().getByText("1 video credit")).toBeInTheDocument();
  });

  it("has My books and Settings in the bar, and no Credits", () => {
    show();

    const bar = within(header().getByRole("navigation", { name: "Main" }));
    expect(bar.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/books", "/settings"]);
  });

  it("holds My books, Settings, and Sign out in the menu", async () => {
    show();
    await userEvent.click(header().getByRole("button", { name: "Menu" }));

    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["My books", "Settings", "Sign out"]);
    expect(items[0]).toHaveAttribute("href", "/books");
    expect(items[1]).toHaveAttribute("href", "/settings");
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs out from the menu", async () => {
    show();
    await userEvent.click(header().getByRole("button", { name: "Menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("shows no steps on a page that passes none", () => {
    show();

    expect(screen.queryByRole("list", { name: "Steps" })).not.toBeInTheDocument();
  });

  it.each([
    ["idea", 0],
    ["review", 1],
    ["read", 2],
    ["share", 3],
  ] as const)("shows where %s stands among the steps, none of them a link", (step, at) => {
    show(step);

    const items = within(header().getByRole("list", { name: "Steps" })).getAllByRole("listitem");
    const names = ["Idea", "Review", "Read", "Share"];
    expect(items).toHaveLength(4);
    items.forEach((item, index) => {
      expect(within(item).getByText(names[index]!)).toBeInTheDocument();
      expect(within(item).queryByRole("link")).not.toBeInTheDocument();
      expect(Boolean(within(item).queryByText("done"))).toBe(index < at);
      expect(Boolean(item.querySelector("svg"))).toBe(index < at);
      expect(item.getAttribute("aria-current")).toBe(index === at ? "step" : null);
    });
  });

  it("says Sample mode while every provider is a mock", () => {
    providers = { PROVIDER_STORY: "mock:slow" };
    show();

    expect(header().getByText("Sample mode")).toBeInTheDocument();
  });

  // jsdom has no layout; these are the classes the widths in a real browser rest on.
  it("gives the badge its own row on a phone, so the name, balances, and menu keep one", () => {
    show();

    expect(header().getByText("Sample mode").parentElement).toHaveClass("order-last", "w-full", "sm:order-none", "sm:w-auto");
    expect(header().getByRole("navigation", { name: "Main" })).toHaveClass("hidden", "md:flex");
  });

  it("drops the badge once one provider is real", () => {
    providers = { PROVIDER_VOICE: "fal:some-voice" };
    show();

    expect(screen.queryByText("Sample mode")).not.toBeInTheDocument();
  });
});
