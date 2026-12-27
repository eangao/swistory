import { act, fireEvent } from "@testing-library/react";

// jsdom loads no picture, so no page could ever be approved in a test of a screen.

const WIDTH = 1024;

/** Every picture is there as soon as it is drawn, as from the browser's cache. For `beforeEach`; undo with `vi.restoreAllMocks()`. */
export function picturesLoad(): void {
  const image = window.HTMLImageElement.prototype;
  vi.spyOn(image, "complete", "get").mockReturnValue(true);
  vi.spyOn(image, "naturalWidth", "get").mockReturnValue(WIDTH);
}

/** This one picture comes in now. */
export async function pictureLoads(image: HTMLElement): Promise<void> {
  Object.defineProperty(image, "naturalWidth", { configurable: true, value: WIDTH });
  await act(async () => void fireEvent.load(image));
}

/** This one picture cannot be had from the address it has now. */
export async function pictureFails(image: HTMLElement): Promise<void> {
  await act(async () => void fireEvent.error(image));
}
