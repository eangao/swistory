export {};

// Loaded afresh each time: the env module keeps its first answer.
async function siteOrigin() {
  vi.resetModules();
  return (await import("./site-origin")).siteOrigin();
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://creator.example.com/");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_BRANCH_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("siteOrigin", () => {
  it("is the site's address with no trailing slash", async () => {
    await expect(siteOrigin()).resolves.toBe("https://creator.example.com");
  });

  it("is the branch address on a preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_BRANCH_URL", "swistory-git-topic.example.app");

    await expect(siteOrigin()).resolves.toBe("https://swistory-git-topic.example.app");
  });

  it("is the site's address in production, even with a branch address", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_BRANCH_URL", "swistory-git-main.example.app");

    await expect(siteOrigin()).resolves.toBe("https://creator.example.com");
  });
});
