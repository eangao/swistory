/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { sampleBook } from "@swistory/story-engine/sample/book";
import HomePage, { dynamic, metadata } from "./page";

const session = vi.hoisted(() => ({ getClaims: vi.fn() }));
vi.mock("@swistory/shared/auth/claims", async (importOriginal) => {
  const real = await importOriginal<typeof import("@swistory/shared/auth/claims")>();
  return { getClaims: () => session.getClaims(real.getClaims) };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
beforeEach(() => {
  session.getClaims.mockReset().mockResolvedValue(null);
});

const show = async () => render(await HomePage());
const banner = () => within(screen.getByRole("banner"));
const links = (scope: ReturnType<typeof banner>) =>
  scope.getAllByRole("link").map((each) => [each.textContent, each.getAttribute("href")]);

describe("the landing page", () => {
  it("says what swiStories is, with the two ways on", async () => {
    await show();

    expect(
      screen.getByRole("heading", { level: 1, name: "Story books for your child, made from your idea" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Bible stories and character-building stories with pictures, read-along narration and video. You check every page before your child sees it.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Make a story book" })).toHaveAttribute("href", "/create");
    expect(screen.getByRole("link", { name: "See a sample book" })).toHaveAttribute("href", "/sample");
  });

  it("keeps the outline button's outline", async () => {
    await show();

    // The base button's clear border would otherwise hide it.
    const sample = screen.getByRole("link", { name: "See a sample book" });
    expect(sample).toHaveClass("border-swi-primary");
    expect(sample).not.toHaveClass("border-transparent");
  });

  it("offers sign in and a new story to somebody signed out", async () => {
    await show();

    expect(links(banner())).toEqual([
      ["swiStories", "/"],
      ["Sign in", "/sign-in"],
      ["Make a story", "/create"],
    ]);
  });

  it("offers My books to somebody signed in", async () => {
    session.getClaims.mockResolvedValue({ sub: "a", email: null, amr: [] });
    await show();

    expect(links(banner())).toEqual([
      ["swiStories", "/"],
      ["My books", "/books"],
    ]);
  });

  it("shows the signed out bar, and logs no address, when the session cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    session.getClaims.mockRejectedValue(new Error("No answer for parent@example.com"));
    await show();

    expect(banner().getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain("parent@example.com");
  });

  it("renders with no Supabase values", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    session.getClaims.mockImplementation((real: () => unknown) => real());
    await show();

    expect(banner().getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it("shows the sample book's own cover, title, reference, and ages", async () => {
    await show();

    expect(screen.getByRole("img", { name: `Cover of ${sampleBook.title}` })).toHaveAttribute(
      "src",
      "/sample-files/cover.png",
    );
    expect(screen.getByRole("heading", { level: 2, name: sampleBook.title })).toBeInTheDocument();
    const ages = sampleBook.ageBand.replace("-", " to ");
    expect(screen.getByText(`Sample book · ${sampleBook.scriptureRef} · Ages ${ages}`)).toBeInTheDocument();
  });

  it("lists the four steps, with a story plan", async () => {
    await show();

    const steps = within(screen.getByRole("list", { name: "How it works" })).getAllByRole("listitem");
    expect(steps.map((step) => within(step).getByRole("heading", { level: 3 }).textContent)).toEqual([
      "Tell us your idea",
      "We write the story plan",
      "Check every page",
      "Read, download or watch",
    ]);
  });

  it("names the three audiences in the mock's words", async () => {
    await show();

    const list = screen.getByRole("list", { name: "Made for the grown-ups who read to children" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((each) => [each.querySelector("h3")?.textContent, each.querySelector("p")?.textContent]),
    ).toEqual([
      ["Parents", "Bedtime stories about the things your child is learning right now."],
      ["Teachers", "A story book for this week's lesson, matched to the age of your class."],
      ["Children's ministry", "Bible stories that stay true to the passage, with the reference on every book."],
    ]);
  });

  it("ends with who makes the stories, and the terms and privacy notice", async () => {
    await show();

    const footer = within(screen.getByRole("contentinfo"));
    expect(
      footer.getByText("Stories and pictures are made with AI and checked by you. Children read without an account."),
    ).toBeInTheDocument();
    expect(links(footer)).toEqual([
      ["Terms", "/terms"],
      ["Privacy Notice", "/privacy"],
    ]);
  });

  it("is the one page search engines may index, and is made on each request", () => {
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(dynamic).toBe("force-dynamic");
  });

  it("drops the old tagline and disclaimer, and never says story prompt", async () => {
    await show();

    expect(document.body.textContent).not.toMatch(/Imagine it|Users are responsible|story prompt|being built|We are building/i);
  });
});
