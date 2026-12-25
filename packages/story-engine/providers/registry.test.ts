import { capability, type Capability } from "../contract";
import { resolveProvider } from ".";

const names: Record<Capability, string> = {
  story_plan: "PROVIDER_STORY_PLAN",
  story: "PROVIDER_STORY",
  rewrite: "PROVIDER_REWRITE",
  faithfulness: "PROVIDER_FAITHFULNESS",
  picture: "PROVIDER_PICTURE",
  picture_check: "PROVIDER_PICTURE_CHECK",
  voice: "PROVIDER_VOICE",
  screen: "PROVIDER_SCREEN",
};

describe("resolveProvider", () => {
  it.each(capability.options)("%s: unset, empty, or mock is the mock adapter", (name) => {
    for (const env of [{}, { [names[name]]: "" }, { [names[name]]: "mock" }]) {
      expect(resolveProvider(name, env)).toMatchObject({ capability: name, provider: "mock", model: "sample" });
    }
  });

  it("the model part picks how the mock behaves", () => {
    expect(resolveProvider("picture", { PROVIDER_PICTURE: "mock:fail" }).model).toBe("fail");
  });

  it.each(["acme", ":model", "acme:", " : "])("a value like %j is an error naming its variable", (value) => {
    expect(() => resolveProvider("voice", { PROVIDER_VOICE: value })).toThrow(/^PROVIDER_VOICE /);
  });

  it("an unknown provider, or a mock that does not exist, is an error and never the mock", () => {
    expect(() => resolveProvider("voice", { PROVIDER_VOICE: "acme:v1" })).toThrow(/^PROVIDER_VOICE /);
    expect(() => resolveProvider("voice", { PROVIDER_VOICE: "mock:slwo" })).toThrow(/^PROVIDER_VOICE /);
  });

  it("an error never shows the value, which may be a key pasted in the wrong place", () => {
    expect(() => resolveProvider("voice", { PROVIDER_VOICE: "sk-secret:v1" })).not.toThrow(/sk-secret/);
  });

  it("a bad value is not worth another try", () => {
    expect.assertions(1);
    try {
      resolveProvider("voice", { PROVIDER_VOICE: "acme" });
    } catch (error) {
      expect(error).toMatchObject({ code: "provider_error", retryable: false });
    }
  });
});

describe("it fails closed", () => {
  const real = ["PROVIDER_STORY_PLAN", "PROVIDER_STORY", "PROVIDER_REWRITE", "PROVIDER_PICTURE", "PROVIDER_VOICE"];

  it.each(real)("with a real %s, a mock screen or picture check is an error", (name) => {
    const env = { [name]: "acme:v1" };
    expect(() => resolveProvider("screen", env)).toThrow(/^PROVIDER_SCREEN /);
    expect(() => resolveProvider("picture_check", env)).toThrow(/^PROVIDER_PICTURE_CHECK /);
    expect(() => resolveProvider("picture_check", { ...env, PROVIDER_PICTURE_CHECK: "mock:fail" })).toThrow();
  });

  it("with everything on mocks, both resolve", () => {
    const env = Object.fromEntries(real.map((name) => [name, "mock:slow"]));
    expect(resolveProvider("screen", env).provider).toBe("mock");
    expect(resolveProvider("picture_check", env).provider).toBe("mock");
  });
});
