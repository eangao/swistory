/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { seedPlaceholderPrices } from "@swistory/shared/db/prices";
import { addAuthUser } from "@swistory/shared/db/testing";
import type { BookChoices } from "@swistory/story-engine/contract";
import { createBook, ensureAccount } from "@swistory/story-engine/store";
import { openTestDb, testDb } from "@/testing/db";
import { redirectFrom } from "@/testing/navigation";
import CreatePage, { maxDuration } from "./page";

const requireAccount = vi.fn();
vi.mock("@/server/gate", () => ({ requireAccount: () => requireAccount() }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
vi.mock("@/server/create-actions", () => ({ writeStoryPlan: vi.fn(), saveDraft: vi.fn(), startStoryBook: vi.fn() }));
const readStylePictures = vi.fn();
vi.mock("@/server/style-pictures", () => ({ readStylePictures: () => readStylePictures() }));
vi.mock("@/server/go-to", async () => ({ goTo: (await import("@/testing/navigation")).redirect }));
vi.mock("@swistory/shared/env", () => ({ providerEnv: () => ({}), storageEnv: () => null }));
vi.mock("@swistory/shared/db", () => import("@/testing/db"));

openTestDb();
beforeAll(async () => {
  await seedPlaceholderPrices(testDb().db);
});
beforeEach(() => {
  readStylePictures.mockReset().mockResolvedValue({});
});
afterEach(cleanup);

const choices: BookChoices = {
  kind: "bible",
  idea: "the lost sheep, from the NIV",
  storyPlan: "A shepherd looks for one sheep.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 10,
  styleId: "clay-3d",
  translation: "web",
};

async function newOwner(settings = {}) {
  const id = await addAuthUser(testDb().client);
  await ensureAccount(testDb().db, { id, email: "parent@example.com" });
  requireAccount.mockReset().mockResolvedValue({ id, settings, pictureCredits: 3, videoCredits: 0 });
  return id;
}
const open = (book?: string | string[]) => CreatePage({ searchParams: Promise.resolve({ book }) });
const ideaBox = () => screen.getByRole("textbox", { name: "Your idea, in your own words" });

describe("the Create page", () => {
  it("asks the gate and shows an empty screen at the first step", async () => {
    await newOwner();
    render(await open());

    expect(requireAccount).toHaveBeenCalledTimes(1);
    expect(within(screen.getByRole("list", { name: "Steps" })).getAllByRole("listitem")[0]).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("heading", { level: 1, name: "What story shall we make?" })).toBeInTheDocument();
    expect(ideaBox()).toHaveValue("");
  });

  it("reads the costs from the price rows", async () => {
    await newOwner();
    render(await open());

    expect(screen.getByRole("button", { name: /^Create my story book · \d+ picture credits?$/ })).toBeInTheDocument();
  });

  it.each([
    [{}, "Jesus is shown with a kind face."],
    [{ jesusDepiction: null }, "Jesus is shown with a kind face."],
    [{ jesusDepiction: "no-face" }, "Jesus is shown without his face."],
    [{ jesusDepiction: "not-drawn" }, "Jesus is not drawn."],
  ])("says how the account has Jesus shown: %o", async (settings, words) => {
    await newOwner(settings);
    render(await open());

    expect(screen.getByText(words, { exact: false })).toBeInTheDocument();
  });

  it("hands down the style samples there are", async () => {
    readStylePictures.mockResolvedValue({ "clay-3d": "/styles/clay-3d.webp" });
    await newOwner();
    render(await open());

    const tile = screen.getByRole("button", { name: "Clay 3D" });
    expect(tile.querySelector("img")).toHaveAttribute("src", "/styles/clay-3d.webp");
  });

  it("opens a draft with what was saved", async () => {
    const book = await createBook(testDb().db, await newOwner(), choices);
    render(await open(book.id));

    expect(ideaBox()).toHaveValue(choices.idea);
    expect(screen.getByRole("textbox", { name: "Story plan, made from your idea" })).toHaveValue(choices.storyPlan);
    expect(screen.getByText(/^You mentioned the NIV\./)).toBeInTheDocument();
  });

  it("sends an id that is not the account's to an empty page", async () => {
    const book = await createBook(testDb().db, await newOwner(), choices);
    await newOwner();

    expect(await redirectFrom(() => open(book.id))).toBe("/create");
    expect(await redirectFrom(() => open("not-an-id"))).toBe("/create");
  });

  it("opens none when the address names several", async () => {
    const book = await createBook(testDb().db, await newOwner(), choices);
    render(await open([book.id, book.id]));

    expect(ideaBox()).toHaveValue("");
  });

  it("gives a slow plan the time it needs", () => {
    expect(maxDuration).toBe(180);
  });
});
