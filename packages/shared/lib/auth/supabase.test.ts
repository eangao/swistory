import type { Mock } from "vitest";

const createServerClient: Mock<(...args: unknown[]) => { kind: string }> = vi.fn(() => ({ kind: "server" }));
const createBrowserClient: Mock<(...args: unknown[]) => { kind: string }> = vi.fn(() => ({ kind: "browser" }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClient(...args),
  createBrowserClient: (...args: unknown[]) => createBrowserClient(...args),
}));

const cookieStore = {
  getAll: vi.fn(() => [{ name: "sb-token", value: "abc" }]),
  set: vi.fn(),
};
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

type CookieAdapter = {
  cookies: {
    getAll: () => { name: string; value: string }[];
    setAll: (cookies: { name: string; value: string; options: Record<string, unknown> }[]) => void;
  };
};

const PROJECT_URL = "https://test-project.supabase.co";
const KEY = "sb_publishable_test";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", KEY);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createSupabaseServerClient", () => {
  async function make() {
    const { createSupabaseServerClient } = await import("./supabase-server");
    const client = await createSupabaseServerClient();
    const [url, key, options] = createServerClient.mock.calls[0] as [string, string, CookieAdapter];
    return { client, url, key, cookies: options.cookies };
  }

  it("is made with the project url and the publishable key", async () => {
    const { client, url, key } = await make();

    expect(client).toEqual({ kind: "server" });
    expect(url).toBe(PROJECT_URL);
    expect(key).toBe(KEY);
  });

  it("reads the request's cookies", async () => {
    const { cookies } = await make();

    expect(cookies.getAll()).toEqual([{ name: "sb-token", value: "abc" }]);
  });

  it("writes each cookie Supabase sets, with its options", async () => {
    const { cookies } = await make();

    cookies.setAll([
      { name: "sb-a", value: "1", options: { path: "/" } },
      { name: "sb-b", value: "2", options: { httpOnly: true } },
    ]);

    expect(cookieStore.set).toHaveBeenCalledWith("sb-a", "1", { path: "/" });
    expect(cookieStore.set).toHaveBeenCalledWith("sb-b", "2", { httpOnly: true });
  });

  it("does not throw in a server component, where cookies cannot be set", async () => {
    const { cookies } = await make();
    cookieStore.set.mockImplementationOnce(() => {
      throw new Error("Cookies can only be modified in a Server Action or Route Handler.");
    });

    expect(() => cookies.setAll([{ name: "sb-a", value: "1", options: {} }])).not.toThrow();
  });
});

describe("createSupabaseBrowserClient", () => {
  it("is made with the project url and the publishable key", async () => {
    const { createSupabaseBrowserClient } = await import("./supabase-browser");

    expect(createSupabaseBrowserClient()).toEqual({ kind: "browser" });
    expect(createBrowserClient).toHaveBeenCalledWith(PROJECT_URL, KEY);
  });
});
