import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";

type SetCookies = (
  cookies: { name: string; value: string; options: Record<string, unknown> }[],
  headers: Record<string, string>,
) => void;

const getClaims = vi.fn();
const createServerClient = vi.fn((setAll: SetCookies) => ({ auth: { getClaims: () => getClaims(setAll) } }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: { setAll: SetCookies } }) =>
    createServerClient(options.cookies.setAll),
}));

const ORIGIN = "http://localhost:3000";

// Loaded afresh each time: the env module keeps its first answer.
async function visit(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  vi.resetModules();
  const { proxy } = await import("./proxy");
  return proxy(new NextRequest(new URL(path, ORIGIN), init));
}

const renewSession = (setAll: SetCookies) =>
  setAll([{ name: "sb-token", value: "new", options: { path: "/", httpOnly: true } }], {});

const signedIn = () => getClaims.mockResolvedValue({ data: { claims: { sub: "account-1" } }, error: null });

const goesTo = (response: Response) => response.headers.get("location")?.replace(ORIGIN, "");
const passes = (response: Response) => response.headers.get("x-middleware-next") === "1";
// How NextResponse.next() tells Next which headers the passed on request carries.
const pathHeader = (response: Response) => response.headers.get("x-middleware-request-x-swistory-path");

beforeEach(() => {
  vi.clearAllMocks();
  getClaims.mockResolvedValue({ data: null, error: null });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", ORIGIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("signed out", () => {
  it("goes to sign in, carrying the path and query", async () => {
    const response = await visit("/books/abc?x=1");

    expect(response.status).toBe(307);
    expect(goesTo(response)).toBe("/sign-in?next=%2Fbooks%2Fabc%3Fx%3D1");
  });

  it.each([
    "/",
    "/terms",
    "/privacy",
    "/sample",
    "/sample-files/pages/1.svg",
    "/sign-in",
    "/auth/callback?code=1",
    "/auth/ended",
  ])("may open %s", async (path) => {
    const response = await visit(path);

    expect(passes(response)).toBe(true);
    expect(pathHeader(response)).toBe(path);
  });

  it.each(["/samples", "/termsx", "/consent", "/not-listed"])("may not open %s", async (path) => {
    expect(goesTo(await visit(path))).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
  });

  it("never carries on a path that leads to another site", async () => {
    expect(goesTo(await visit(`${ORIGIN}//evil.com`))).toBe("/sign-in?next=%2Fbooks");
  });

  it("lets a server action through, for its own gate to answer", async () => {
    const response = await visit("/settings", { method: "POST", headers: { "next-action": "abc" } });

    expect(passes(response)).toBe(true);
    expect(pathHeader(response)).toBe("/settings");
  });

  it("does not take a GET for a server action", async () => {
    const response = await visit("/settings", { headers: { "next-action": "abc" } });

    expect(goesTo(response)).toBe("/sign-in?next=%2Fsettings");
  });

  it("turns any other post into a GET of sign in", async () => {
    const response = await visit("/settings", { method: "POST" });

    expect(response.status).toBe(303);
    expect(goesTo(response)).toBe("/sign-in?next=%2Fsettings");
  });
});

describe("signed in", () => {
  beforeEach(signedIn);

  it("passes, with the path header over a forged one", async () => {
    const response = await visit("/books?show=bible", { headers: { "x-swistory-path": "//evil.com" } });

    expect(passes(response)).toBe(true);
    expect(pathHeader(response)).toBe("/books?show=bible");
  });

  it.each([
    ["/sign-in?next=/settings", "/settings"],
    ["/sign-in?next=%2Fbooks%3Fshow%3Dbible", "/books?show=bible"],
    ["/sign-in?next=//evil.com", "/books"],
    ["/sign-in?next=/.//evil.com", "/books"],
    ["/sign-in?next=/sign-in", "/books"],
    ["/sign-in", "/books"],
  ])("%s goes on to %s", async (path, next) => {
    expect(goesTo(await visit(path))).toBe(next);
    expect(goesTo(await visit(path, { method: "HEAD" }))).toBe(next);
  });

  it.each<Record<string, string>>([{}, { "next-action": "abc" }])("lets a post to sign in finish (%o)", async (headers) => {
    const response = await visit("/sign-in", { method: "POST", headers });

    expect(passes(response)).toBe(true);
    expect(pathHeader(response)).toBe("/sign-in");
  });
});

describe("a renewed session", () => {
  it("is kept when a signed in visit is sent on", async () => {
    getClaims.mockImplementation(async (setAll: SetCookies) => {
      renewSession(setAll);
      return { data: { claims: { sub: "account-1" } }, error: null };
    });

    const response = await visit("/sign-in?next=/settings");

    expect(goesTo(response)).toBe("/settings");
    expect(response.cookies.get("sb-token")).toMatchObject({ value: "new", httpOnly: true });
  });

  it("keeps cleared cookies on the way to sign in", async () => {
    getClaims.mockImplementation(async (setAll: SetCookies) => {
      setAll([{ name: "sb-token", value: "", options: { path: "/", maxAge: 0 } }], {});
      return { data: null, error: null };
    });

    const response = await visit("/books");

    expect(goesTo(response)).toBe("/sign-in?next=%2Fbooks");
    expect(response.headers.get("set-cookie")).toMatch(/^sb-token=;.*Max-Age=0/);
  });
});

describe("with no Supabase values", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
  });

  it("opens the public pages and sends the rest to sign in", async () => {
    expect(passes(await visit("/"))).toBe(true);
    expect(goesTo(await visit("/books"))).toBe("/sign-in?next=%2Fbooks");
    expect(createServerClient).not.toHaveBeenCalled();
  });
});

describe("the matcher", () => {
  const matches = async (url: string) => doesProxyMatch({ config: (await import("./proxy")).config, url });

  it.each(["/_next/static/x.js", "/_next/image?url=x", "/favicon.ico"])("skips %s", async (url) => {
    expect(await matches(url)).toBe(false);
  });

  it.each(["/", "/books", "/books/a.png", "/favicon.icon", "/_nextdoor"])("runs on %s", async (url) => {
    expect(await matches(url)).toBe(true);
  });
});
