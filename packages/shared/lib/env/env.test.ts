import { clientEnvSchema, dbEnvSchema, emailEnvSchema } from "./schema";
import { parseEnv } from "./parse";

const client = {
  NEXT_PUBLIC_SUPABASE_URL: "https://test-project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("returns the values when all are set", () => {
    expect(parseEnv(clientEnvSchema, client)).toEqual(client);
  });

  it("names a missing value and points at .env.example", () => {
    expect(() => parseEnv(clientEnvSchema, { ...client, NEXT_PUBLIC_SUPABASE_URL: undefined })).toThrow(
      "Missing or invalid environment variables: NEXT_PUBLIC_SUPABASE_URL. See .env.example.",
    );
  });

  it("counts an empty string as unset, as .env.example ships them", () => {
    expect(() => parseEnv(clientEnvSchema, { ...client, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" })).toThrow(
      "Missing or invalid environment variables: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. See .env.example.",
    );
  });

  it("names every bad value once", () => {
    expect(() => parseEnv(clientEnvSchema, { NEXT_PUBLIC_SITE_URL: "swistories.com" })).toThrow(
      "Missing or invalid environment variables: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_SITE_URL. See .env.example.",
    );
  });

  it("never puts a value in the error", () => {
    const attempt = () => parseEnv(dbEnvSchema, { DATABASE_URL: "not-a-url-with-secret" });
    expect(attempt).toThrow("DATABASE_URL");
    expect(attempt).not.toThrow(/secret/);
  });

  it("leaves the email values optional, so the app runs with no key", () => {
    expect(parseEnv(emailEnvSchema, { RESEND_API_KEY: "", EMAIL_FROM: undefined })).toEqual({});
    expect(parseEnv(emailEnvSchema, { RESEND_API_KEY: "re_test" })).toEqual({ RESEND_API_KEY: "re_test" });
  });
});

describe("the env readers", () => {
  async function load() {
    vi.resetModules();
    return import("./index");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not read anything at import, so a build needs no values", async () => {
    for (const name of Object.keys(client)) vi.stubEnv(name, "");
    vi.stubEnv("DATABASE_URL", "");

    await expect(load()).resolves.toBeDefined();
  });

  it("throws on first use when a value is missing", async () => {
    for (const name of Object.keys(client)) vi.stubEnv(name, "");
    const env = await load();

    expect(() => env.clientEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("reads the client values", async () => {
    for (const [name, value] of Object.entries(client)) vi.stubEnv(name, value);
    const env = await load();

    expect(env.clientEnv()).toEqual(client);
  });

  it("reads the database url", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://postgres:postgres@localhost:6543/postgres");
    const env = await load();

    expect(env.dbEnv().DATABASE_URL).toBe("postgresql://postgres:postgres@localhost:6543/postgres");
  });

  it("parses once and keeps the result", async () => {
    for (const [name, value] of Object.entries(client)) vi.stubEnv(name, value);
    const env = await load();
    const first = env.clientEnv();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://creator.swistories.com");

    expect(env.clientEnv()).toBe(first);
  });

  const r2 = {
    R2_ACCOUNT_ID: "account",
    R2_ACCESS_KEY_ID: "key-id",
    R2_SECRET_ACCESS_KEY: "very-secret",
    R2_BUCKET_NAME: "swistory-dev",
  };

  it("reads the storage values as a group", async () => {
    for (const [name, value] of Object.entries(r2)) vi.stubEnv(name, value);
    const env = await load();

    expect(env.storageEnv()).toEqual(r2);
  });

  it("no storage value set is null, so the memory store runs", async () => {
    for (const name of Object.keys(r2)) vi.stubEnv(name, "");
    const env = await load();

    expect(env.storageEnv()).toBeNull();
  });

  it("some storage values set is an error naming the missing ones, never a quiet fall back", async () => {
    for (const [name, value] of Object.entries(r2)) vi.stubEnv(name, value);
    vi.stubEnv("R2_BUCKET_NAME", "");
    vi.stubEnv("R2_ACCOUNT_ID", "");
    const env = await load();

    expect(() => env.storageEnv()).toThrow(
      "Missing or invalid environment variables: R2_ACCOUNT_ID, R2_BUCKET_NAME. See .env.example.",
    );
    expect(() => env.storageEnv()).not.toThrow(/very-secret/);
  });

  it("reads the eight provider values, each optional", async () => {
    for (const name of [
      "PROVIDER_STORY_PLAN",
      "PROVIDER_STORY",
      "PROVIDER_REWRITE",
      "PROVIDER_FAITHFULNESS",
      "PROVIDER_PICTURE_CHECK",
      "PROVIDER_VOICE",
      "PROVIDER_SCREEN",
    ]) {
      vi.stubEnv(name, "");
    }
    vi.stubEnv("PROVIDER_PICTURE", "mock:fail");
    const env = await load();

    expect(env.providerEnv()).toEqual({ PROVIDER_PICTURE: "mock:fail" });
  });
});

describe("sign in values", () => {
  async function load(values: Record<string, string | undefined>) {
    vi.resetModules();
    for (const name of [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SECRET_KEY",
      "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
      "VERCEL_ENV",
      "VERCEL_BRANCH_URL",
    ]) {
      vi.stubEnv(name, values[name]);
    }
    return import("./index");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const url = "https://test-project.supabase.co";
  const key = "sb_publishable_test";

  it.each([
    ["neither is set", undefined, undefined, false],
    ["only the url is set", url, undefined, false],
    ["only the key is set", undefined, key, false],
    ["both are empty", "", "", false],
    ["both are set", url, key, true],
  ])("knows whether Supabase is configured when %s", async (_case, urlValue, keyValue, expected) => {
    const env = await load({
      NEXT_PUBLIC_SUPABASE_URL: urlValue,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: keyValue,
    });

    expect(env.supabaseConfigured()).toBe(expected);
  });

  it.each([undefined, ""])("the secret key and the site key are null when %j", async (value) => {
    const env = await load({ SUPABASE_SECRET_KEY: value, NEXT_PUBLIC_TURNSTILE_SITE_KEY: value });

    expect(env.supabaseSecretKey()).toBeNull();
    expect(env.turnstileSiteKey()).toBeNull();
  });

  it("reads the secret key and the site key", async () => {
    const env = await load({ SUPABASE_SECRET_KEY: "sb_secret_test", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site-key" });

    expect(env.supabaseSecretKey()).toBe("sb_secret_test");
    expect(env.turnstileSiteKey()).toBe("site-key");
  });

  it("reads what Vercel says about the deployment, when it says anything", async () => {
    const none = await load({});
    expect(none.vercelEnv()).toEqual({});

    const preview = await load({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "branch.vercel.app" });
    expect(preview.vercelEnv()).toEqual({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "branch.vercel.app" });
  });
});

describe("background runs", () => {
  async function load(value: string | undefined) {
    vi.resetModules();
    vi.stubEnv("TRIGGER_SECRET_KEY", value);
    return import("./index");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["set", "test-key", true],
    ["unset", undefined, false],
    ["empty", "", false],
  ])("are switched on or off by the key: %s", async (_case, value, expected) => {
    const env = await load(value);

    expect(env.triggerConfigured()).toBe(expected);
  });
});

describe("the key for the story's words", () => {
  async function load(value: string | undefined) {
    vi.resetModules();
    vi.stubEnv("ANTHROPIC_API_KEY", value);
    return import("./index");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["unset", undefined, null],
    ["empty", "", null],
    ["set", "test-key", "test-key"],
  ])("when it is %s", async (_case, value, expected) => {
    const env = await load(value);

    expect(env.anthropicApiKey()).toBe(expected);
  });
});

describe("the key for the pictures", () => {
  async function load(value: string | undefined) {
    vi.resetModules();
    vi.stubEnv("FAL_KEY", value);
    return import("./index");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["unset", undefined, null],
    ["empty", "", null],
    ["set", "test-key", "test-key"],
  ])("when it is %s", async (_case, value, expected) => {
    const env = await load(value);

    expect(env.falKey()).toBe(expected);
  });
});
