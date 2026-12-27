/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fileAt, shownBook } from "@/testing/shown";
import { CoverPicture } from "./cover-picture";
import type { BookHold } from "./use-book";

const drawTitle = vi.fn();
const show = (shown = shownBook(), title: BookHold["title"] = "idle") =>
  render(
    <CoverPicture
      hold={{ shown, title, drawTitle, refresh: vi.fn(), onPictureError: vi.fn(), unreachable: false }}
    />,
  );

afterEach(cleanup);

it("is the picture with the title on it", () => {
  show();
  expect(screen.getByRole("img", { name: "The cover of The Lost Sheep" })).toHaveAttribute(
    "src",
    fileAt("cover-titled").url,
  );
});

it("never shows the one without, and says that the title is on its way", () => {
  show(shownBook({ cover: { titled: null } }), "drawing");
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByText("Putting the title on...")).toBeInTheDocument();
});

it("can try again when the title could not be drawn", async () => {
  show(shownBook({ cover: { titled: null } }), "failed");
  expect(screen.getByText("The title could not be put on the cover.")).toBeInTheDocument();
  expect(screen.queryByText("Putting the title on...")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(drawTitle).toHaveBeenCalledOnce();
});

it("keeps the old one under a soft cover while a new one is drawn", () => {
  const shown = shownBook();
  shown.parts.cover = { ...shown.parts.cover, open: "cover" };
  show(shown);
  expect(screen.getByRole("img")).toBeInTheDocument();
  expect(screen.getByText("Drawing a new cover picture...")).toBeInTheDocument();
});

it("says when it could not be made", () => {
  show(shownBook({ cover: { art: null, titled: null, artState: "failed" } }));
  expect(screen.getByText("The cover picture could not be made.")).toBeInTheDocument();
});
