/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import type { BookCard } from "@swistory/story-engine/store";
import { BookCardTile } from "./book-card";

afterEach(cleanup);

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

    expect(screen.getByText(badge)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", href);
    // Named by its book, so a list of buttons can be told apart.
    expect(screen.getByRole("link")).toHaveAccessibleName(`${button}: Daniel and the Lions`);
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

  it("is an untitled story before the story is written", () => {
    render(<BookCardTile book={{ ...card, title: "", state: "draft" }} coverUrl={null} />);

    expect(screen.getByRole("heading", { level: 2, name: "Untitled story" })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName("Keep writing: Untitled story");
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
