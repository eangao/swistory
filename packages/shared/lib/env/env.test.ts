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
    expect(() => parseEnv(clientEnvSchema, { NEXT_PUBLIC_SITE_URL: "swistory.com" })).toThrow(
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
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://creator.swistory.com");

    expect(env.clientEnv()).toBe(first);
  });
});
