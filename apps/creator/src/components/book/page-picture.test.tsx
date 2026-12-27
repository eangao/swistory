/** @vitest-environment jsdom */
import { StrictMode, type ComponentProps } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { later } from "@/testing/book-actions";
import { pictureFails, pictureLoads, picturesLoad } from "@/testing/pictures";
import { fileAt } from "@/testing/shown";
import { ShownPicture } from "./page-picture";

const LOST = "This picture could not be loaded. Check your connection and load the page again.";
const onLoaded = vi.fn();
const onPictureError = vi.fn();
const picture = (given: Partial<ComponentProps<typeof ShownPicture>> = {}) => (
  <ShownPicture
    file={fileAt("one")}
    alt="A sheep"
    coming={null}
    missing="Missing"
    onPictureError={onPictureError}
    onLoaded={onLoaded}
    {...given}
  />
);
const image = () => screen.getByRole("img");

beforeEach(() => {
  onLoaded.mockReset();
  onPictureError.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a picture that loads", () => {
  it("is told of by its key, and not before", async () => {
    render(picture());
    expect(onLoaded).not.toHaveBeenCalled();
    await pictureLoads(image());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it("is told of when it is there at once", () => {
    picturesLoad();
    render(picture());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it.each([false, true])("is told of when it came before the page woke up (strict mode: %s)", async (strict) => {
    const page = strict ? <StrictMode>{picture()}</StrictMode> : picture();
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(page);
    picturesLoad();
    expect(onLoaded).not.toHaveBeenCalled();
    await act(async () => void render(page, { container, hydrate: true }));
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it("is told of in strict mode", async () => {
    render(<StrictMode>{picture()}</StrictMode>);
    await pictureLoads(image());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it("is not told of when it is broken, though the browser is done with it", async () => {
    vi.spyOn(window.HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    render(picture());
    await act(async () => {});
    expect(onLoaded).not.toHaveBeenCalled();
    // The browser had it on a second try, from the same address.
    await pictureLoads(image());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });
});

describe("a picture that does not load", () => {
  it("waits for a new address, and is told of when that one loads", async () => {
    const asked = later();
    onPictureError.mockReturnValue(asked.promise);
    const { rerender } = render(picture());
    await pictureFails(image());
    expect(onPictureError).toHaveBeenCalledExactlyOnceWith("one");
    expect(screen.queryByText(LOST)).not.toBeInTheDocument();

    rerender(picture({ file: fileAt("one", 2) }));
    await act(async () => asked.give(undefined));
    expect(screen.queryByText(LOST)).not.toBeInTheDocument();
    await pictureLoads(image());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it("says so in its place when the new address fails too, and tries one that comes later", async () => {
    const { rerender } = render(picture());
    const regions = screen.getAllByRole("status");
    const asked = later();
    onPictureError.mockReturnValueOnce(asked.promise);
    await pictureFails(image());
    rerender(picture({ file: fileAt("one", 2) }));
    await act(async () => asked.give(undefined));
    await pictureFails(image());

    expect(regions).toContain(screen.getByText(LOST));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(onLoaded).not.toHaveBeenCalled();

    rerender(picture({ file: fileAt("one", 3) }));
    expect(screen.queryByText(LOST)).not.toBeInTheDocument();
    await pictureLoads(image());
    expect(onLoaded).toHaveBeenCalledWith("one");
  });

  it("says so when no new address came", async () => {
    render(picture());
    await pictureFails(image());
    expect(screen.getByText(LOST)).toBeInTheDocument();
  });

  it("says nothing under the soft cover of a new one", async () => {
    render(picture({ coming: "Drawing a new picture..." }));
    await pictureFails(image());
    expect(screen.queryByText(LOST)).not.toBeInTheDocument();
    expect(screen.getByText("Drawing a new picture...")).toBeInTheDocument();
  });
});
