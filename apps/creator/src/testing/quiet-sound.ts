/** jsdom has no sound: its media calls only log an error. For `beforeEach`; undo with `vi.restoreAllMocks()`. */
export function quietSound(): void {
  const media = window.HTMLMediaElement.prototype;
  vi.spyOn(media, "play").mockResolvedValue();
  vi.spyOn(media, "pause").mockReturnValue();
  vi.spyOn(media, "load").mockReturnValue();
}
