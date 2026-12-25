import { isSampleMode } from "./sample-mode";

describe("sample mode", () => {
  it("is on with no provider set", () => {
    expect(isSampleMode({})).toBe(true);
  });

  it.each(["mock", "mock:fail", "mock:refuse", "mock:slow"])("counts %s as a mock", (value) => {
    expect(isSampleMode({ PROVIDER_STORY: value, PROVIDER_VOICE: "mock" })).toBe(true);
  });

  it("is off with one real provider", () => {
    expect(isSampleMode({ PROVIDER_STORY: "mock", PROVIDER_PICTURE: "fal:some-model" })).toBe(false);
  });

  it("does not take a name that only starts with mock for the mock", () => {
    expect(isSampleMode({ PROVIDER_STORY: "mockingbird:one" })).toBe(false);
  });
});
