import { capability, type Capability } from "../contract";
import { FLUX_3_USD_PER_PICTURE } from "./fal-image/models";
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

describe("the words service, with no key set", () => {
  const models = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"];
  const capabilities: Capability[] = ["screen", "story_plan", "story", "rewrite", "faithfulness", "picture_check"];

  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(capabilities.flatMap((name) => models.map((model) => [name, model] as const)))(
    "%s builds on %s",
    (name, model) => {
      const adapter = resolveProvider(name, { [names[name]]: `anthropic:${model}` });
      expect(adapter).toMatchObject({ capability: name, provider: "anthropic", model });
    },
  );

  it("a model that is not in the table is an error naming the variable", () => {
    const env = { PROVIDER_SCREEN: "anthropic:claude-opus-4-8" };
    expect(() => resolveProvider("screen", env)).toThrow(/^PROVIDER_SCREEN /);
  });

  it("a capability it does not have is an error naming the variable", () => {
    const env = { PROVIDER_PICTURE: "anthropic:claude-opus-5-6" };
    expect(() => resolveProvider("picture", env)).toThrow(/^PROVIDER_PICTURE /);
  });
});

describe("the picture service, with no key set", () => {
  beforeEach(() => {
    vi.stubEnv("FAL_KEY", undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const picture = (model: string) => resolveProvider("picture", { PROVIDER_PICTURE: `fal:${model}` });

  it("builds on nano-banana-3", () => {
    expect(picture("nano-banana-3")).toMatchObject({ capability: "picture", provider: "fal", model: "nano-banana-3" });
  });

  it("builds on flux-3 only with its list price filled in", () => {
    if (FLUX_3_USD_PER_PICTURE === null) {
      expect(() => picture("flux-3")).toThrow("The list price in fal-image/models.ts is not filled in");
    } else {
      expect(picture("flux-3")).toMatchObject({ capability: "picture", provider: "fal", model: "flux-3" });
    }
  });

  it.each(capability.options.filter((name) => name !== "picture"))("does not do %s", (name) => {
    for (const model of ["flux-3", "nano-banana-3"]) {
      expect(() => resolveProvider(name, { [names[name]]: `fal:${model}` })).toThrow(
        new RegExp(`^${names[name]} names a provider or a model`),
      );
    }
  });

  it("a model that is not in the table is an error naming the variable", () => {
    expect(() => picture("other")).toThrow(/^PROVIDER_PICTURE names a provider or a model this app does not have/);
  });

  it("is refused while the picture check is the mock", () => {
    const env = { PROVIDER_PICTURE: "fal:nano-banana-3", PROVIDER_SCREEN: "anthropic:claude-haiku-5-5" };
    expect(() => resolveProvider("picture_check", env)).toThrow(/^PROVIDER_PICTURE_CHECK /);
  });
});
