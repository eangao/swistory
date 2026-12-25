/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import BookPage from "./books/[bookId]/page";
import BooksPage from "./books/page";
import CreatePage from "./create/page";
import Loading from "./loading";
import SettingsPage from "./settings/page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/settings-actions", () => ({ saveSetting: vi.fn() }));
vi.mock("@/server/delete-account-actions", () => ({ deleteAccount: vi.fn(), signInAgain: vi.fn() }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}), storageEnv: () => null }));
// My books' own test reads a database; here it only has to stand in the frame.
vi.mock("@swistory/shared/db", () => ({ getDb: () => ({}) }));
vi.mock("@swistory/story-engine/store", () => ({ listBookCards: async () => [] }));

afterEach(cleanup);
beforeEach(() => {
  requireAccount.mockReset().mockResolvedValue({ email: "parent@example.com", settings: {}, pictureCredits: 3, videoCredits: 0 });
});

const PAGES = [
  ["/books", "My books", () => BooksPage({ searchParams: Promise.resolve({}) })],
  ["/settings", "Settings", SettingsPage],
  ["/create", "Make a new story", CreatePage],
  ["/books/[bookId]", "Your book", BookPage],
] as const;

describe("the signed in pages", () => {
  it.each(PAGES)("%s asks the gate and shows its heading in the frame", async (_, heading, Page) => {
    render(await Page());

    expect(requireAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByText("3 picture credits")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Steps" })).not.toBeInTheDocument();
  });

  it.each(PAGES)("%s shows nothing when the gate turns the visit away", async (_, __, Page) => {
    requireAccount.mockRejectedValue(new Error("turned away"));

    await expect(Page()).rejects.toThrow("turned away");
  });

  it.each(PAGES.slice(2))("%s says it is being built, with a way back", async (_, __, Page) => {
    render(await Page());

    const main = within(screen.getByRole("main"));
    expect(main.getByText("This part of swiStories is being built.")).toBeInTheDocument();
    const back = main.getByRole("link", { name: "Back to My books" });
    expect(back).toHaveAttribute("href", "/books");
    // The base button's clear border would otherwise hide the outline button's.
    expect(back).toHaveClass("border-swi-primary");
    expect(back).not.toHaveClass("border-transparent");
  });

  it("says it is loading while the database answers", () => {
    render(<Loading />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
});
