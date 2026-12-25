import { metadata } from "./layout";

vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));

describe("the root layout", () => {
  // The creator is a grown-up's workbench: only a page that says otherwise is listed by a search.
  it("asks search engines to stay away", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
