/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { toBookView, type ApprovedBook } from "@swistory/story-engine/contract";
import { sampleBook } from "@swistory/story-engine/sample/book";
import { BookReader } from "./book-reader";

afterEach(cleanup);

const show = async (over: Partial<ApprovedBook>) =>
  render(
    <BookReader
      book={await toBookView({ ...sampleBook, ...over }, (key) => `/files/${key}`)}
      settings={accountSettingsSchema.parse({})}
      backHref="/books"
    />,
  );

const honesty = {
  kind: "character",
  title: "Maya Tells the Truth",
  scriptureRef: null,
  value: "honesty",
  closingVerseRef: "Ephesians 4:25",
} as const;

describe("the stand-in reader", () => {
  it("never calls a character-building story a Bible story, and shows its closing verse", async () => {
    const { container } = await show(honesty);

    expect(screen.getByText("A character-building story")).toBeInTheDocument();
    expect(screen.getByText("Closing verse: Ephesians 4:25")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Bible/);
  });

  it("gives its back links a focus outline that shows on the blue page, at a child's size", async () => {
    await show({});

    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveClass("focus-visible:outline-swi-accent", "min-h-(--swi-touch-read)");
      expect(link).not.toHaveClass("focus-visible:outline-swi-primary");
      // The button's own height would otherwise compete with the reading one.
      expect(link).not.toHaveClass("min-h-13");
    }
  });

  it("leaves the reference off the cover when the cover says so, and keeps it at the end", async () => {
    await show({ cover: { ...sampleBook.cover, showReference: false } });

    expect(screen.getByText("A Bible story")).toBeInTheDocument();
    expect(screen.getAllByText(/Luke 15:3-7/)).toHaveLength(1);
  });
});
