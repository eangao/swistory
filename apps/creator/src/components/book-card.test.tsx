/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import type { BookCard } from "@swistory/story-engine/store";
import { BookCardTile } from "./book-card";

afterEach(cleanup);
vi.mock("@/server/create-actions", () => ({ deleteDraft: vi.fn() }));

const card: BookCard = {
  id: "0b1f4a52-7b1e-4f0e-9a3d-2f7c1d9e5a10",
  title: "Daniel and the Lions",
  kind: "bible",
  state: "in_review",
  ageBand: "9-12",
  idea: "Daniel and the lions",
  pageCount: 10,
  approvedPages: 6,
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  cover: {
    illustrationPrompt: "a prompt",
    art: { key: "books/x/cover.png", mimeType: "image/png", width: 800, height: 600 },
    artState: "ready",
    titled: null,
    titlePosition: "top",
    showReference: true,
    approved: false,
  },
};
const id = card.id;

const STATES = [
  ["draft", "Draft idea", "Keep writing", `/create?book=${id}`],
  ["making", "Being made", "See progress", `/books/${id}`],
  ["failed", "Could not be made", "Try again", `/books/${id}`],
  ["in_review", "4 of 10 to check", "Keep checking", `/books/${id}`],
  ["approved", "Ready", "Read", `/books/${id}/read`],
] as const;

describe("a book's card", () => {
  it.each(STATES)("%s has its badge, its button, and where the button goes", (state, badge, button, href) => {
    render(<BookCardTile book={{ ...card, state }} coverUrl={null} />);
    const words = state === "draft" ? "Daniel and the lions" : "Daniel and the Lions";

    expect(screen.getByText(badge)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", href);
    // Named by its book, so a list of buttons can be told apart.
    expect(screen.getByRole("link")).toHaveAccessibleName(`${button}: ${words}`);
  });

  it("says a stopped book was stopped, and offers to carry on where its progress is", () => {
    render(<BookCardTile book={{ ...card, state: "failed" }} coverUrl={null} stopped />);

    expect(screen.getByText("Stopped")).toBeInTheDocument();
    expect(screen.queryByText("Could not be made")).not.toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", `/books/${id}`);
    expect(screen.getByRole("link")).toHaveAccessibleName("Carry on: Daniel and the Lions");
  });

  it("says the kind and who it is for", () => {
    render(<BookCardTile book={card} coverUrl={null} />);

    expect(screen.getByText("Bible story")).toBeInTheDocument();
    expect(screen.getByText("Ages 9 to 12")).toBeInTheDocument();
    cleanup();
    render(<BookCardTile book={{ ...card, kind: "character", ageBand: "3-5" }} coverUrl={null} />);
    expect(screen.getByText("Character-building")).toBeInTheDocument();
    expect(screen.getByText("Ages 3 to 5")).toBeInTheDocument();
  });

  it("is an untitled story when a book past the draft has no title", () => {
    render(<BookCardTile book={{ ...card, title: "", state: "making" }} coverUrl={null} />);

    expect(screen.getByRole("heading", { level: 2, name: "Untitled story" })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName("See progress: Untitled story");
  });

  it("names a draft by its idea, cut at 80 characters", () => {
    const idea = "a shepherd who counts his sheep at night and finds that one of them is missing from the fold";
    render(<BookCardTile book={{ ...card, title: "", state: "draft", idea }} coverUrl={null} />);

    const words = "a shepherd who counts his sheep at night and finds that one of them is...";
    expect(screen.getByRole("heading", { level: 2, name: words })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName(`Keep writing: ${words}`);
    expect(screen.getByRole("button", { name: `Delete: ${words}` })).toBeInTheDocument();
  });

  it("wraps an idea that is one long word", () => {
    render(<BookCardTile book={{ ...card, state: "draft", idea: "a".repeat(200) }} coverUrl={null} />);

    expect(screen.getByRole("heading", { level: 2, name: `${"a".repeat(77)}...` })).toHaveClass("wrap-anywhere");
  });

  it.each(STATES.filter(([state]) => state !== "draft"))("%s shows its title and cannot be deleted", (state) => {
    render(<BookCardTile book={{ ...card, state }} coverUrl={null} />);

    expect(screen.getByRole("heading", { level: 2, name: "Daniel and the Lions" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the cover at its own size, with no words of its own since the title follows", () => {
    const { container } = render(<BookCardTile book={card} coverUrl="/sample-files/cover.png" />);

    const picture = container.querySelector("img")!;
    expect(picture).toHaveAttribute("src", "/sample-files/cover.png");
    expect(picture).toHaveAttribute("width", "800");
    expect(picture).toHaveAttribute("height", "600");
    expect(picture).toHaveAttribute("alt", "");
  });

  it("is a tinted block with no broken picture when there is no cover", () => {
    const { container } = render(<BookCardTile book={card} coverUrl={null} />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".bg-swi-track[aria-hidden='true']")).not.toBeNull();
  });
});
