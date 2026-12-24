/** @vitest-environment jsdom */
vi.mock("gsap", () => ({ gsap: { to: vi.fn() } }));

import { gsap, shouldSkipAnimations } from "./gsap";

function reducedMotion(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: matches && query === "(prefers-reduced-motion: reduce)", media: query })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("shouldSkipAnimations", () => {
  it("is true when the reader asked for reduced motion", () => {
    reducedMotion(true);

    expect(shouldSkipAnimations()).toBe(true);
  });

  it("is false when they did not", () => {
    reducedMotion(false);

    expect(shouldSkipAnimations()).toBe(false);
  });

  it("is true when the browser cannot say", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(shouldSkipAnimations()).toBe(true);
  });

  it("is true on the server, where there is no window", () => {
    vi.stubGlobal("window", undefined);

    expect(shouldSkipAnimations()).toBe(true);
  });
});

it("hands out gsap itself", () => {
  expect(gsap.to).toBeTypeOf("function");
});
