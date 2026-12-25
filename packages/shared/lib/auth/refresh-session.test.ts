import type { MockInstance } from "vitest";
import { NextRequest } from "next/server";

type SetCookies = (
  cookies: { name: string; value: string; options: Record<string, unknown> }[],
  headers: Record<string, string>,
) => void;
type Adapter = { getAll: () => { name: string; value: string }[]; setAll: SetCookies };

let adapter: Adapter;
const getClaims = vi.fn();
const createServerClient = vi.fn((_url: string, _key: string, options: { cookies: Adapter }) => {
  adapter = options.cookies;
  return { auth: { getClaims } };
});
vi.mock("@supabase/ssr", () => ({
  createServerClient: (url: string, key: string, options: { cookies: Adapter }) =>
    createServerClient(url, key, options),
}));

const signedInClaims = { data: { claims: { sub: "account-1" } }, error: null };
const signedOut = { data: null, error: null };
let logged: MockInstance;

beforeEach(() => {
  vi.clearAllMocks();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
});

afterEach(() => {
  logged.mockRestore();
  vi.unstubAllEnvs();
});

async function refresh(request = new NextRequest("http://localhost:3000/books?sort=new")) {
  vi.resetModules();
  const { refreshSession } = await import("./refresh-session");
  return refreshSession(request);
}

// How NextResponse.next() tells Next which headers the passed on request carries.
const passedOn = (response: Response, name: string) => response.headers.get(`x-middleware-request-${name}`);

describe("refreshSession", () => {
  it("says whether someone is signed in", async () => {
    getClaims.mockResolvedValue(signedInClaims);
    await expect(refresh()).resolves.toMatchObject({ signedIn: true });

    getClaims.mockResolvedValue(signedOut);
    await expect(refresh()).resolves.toMatchObject({ signedIn: false });
  });

  it("passes the request on with its path and query, over anything the browser sent", async () => {
    getClaims.mockResolvedValue(signedOut);
    const request = new NextRequest("http://localhost:3000/books?sort=new", {
      headers: { "x-swistory-path": "https://elsewhere.example.com" },
    });

    const { response } = await refresh(request);

    expect(passedOn(response, "x-swistory-path")).toBe("/books?sort=new");
  });

  it("reads the request's cookies", async () => {
    getClaims.mockResolvedValue(signedOut);
    await refresh(new NextRequest("http://localhost:3000/", { headers: { cookie: "sb-token=old" } }));

    expect(adapter.getAll()).toEqual([{ name: "sb-token", value: "old" }]);
  });

  describe("when Supabase renews the session", () => {
    beforeEach(() => {
      getClaims.mockImplementation(async () => {
        adapter.setAll([{ name: "sb-token", value: "new", options: { path: "/", httpOnly: true } }], {
          "Cache-Control": "private, no-store",
        });
        adapter.setAll([{ name: "sb-token-2", value: "more", options: { path: "/" } }], {});
        return signedInClaims;
      });
    });

    const request = () => new NextRequest("http://localhost:3000/books", { headers: { cookie: "sb-token=old" } });

    it("sets every cookie on the response, with its options and headers", async () => {
      const { response } = await refresh(request());

      expect(response.cookies.get("sb-token")).toMatchObject({ value: "new", path: "/", httpOnly: true });
      expect(response.cookies.get("sb-token-2")).toMatchObject({ value: "more" });
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    });

    it("passes the new values on with the request", async () => {
      const { response } = await refresh(request());

      expect(passedOn(response, "cookie")).toContain("sb-token=new");
      expect(passedOn(response, "cookie")).toContain("sb-token-2=more");
      expect(passedOn(response, "cookie")).not.toContain("old");
    });

    it("keeps the cookies and headers on a redirect", async () => {
      const { redirectTo } = await refresh(request());

      const redirect = redirectTo(new URL("http://localhost:3000/sign-in"));

      expect(redirect.status).toBe(307);
      expect(redirect.headers.get("location")).toBe("http://localhost:3000/sign-in");
      expect(redirect.cookies.get("sb-token")).toMatchObject({ value: "new", httpOnly: true });
      expect(redirect.cookies.get("sb-token-2")).toMatchObject({ value: "more" });
      expect(redirect.headers.get("Cache-Control")).toBe("private, no-store");
    });

    it("can redirect with 303", async () => {
      const { redirectTo } = await refresh(request());

      expect(redirectTo(new URL("http://localhost:3000/sign-in"), 303).status).toBe(303);
    });

    it("keeps the new cookies when something fails afterwards", async () => {
      getClaims.mockImplementation(async () => {
        adapter.setAll([{ name: "sb-token", value: "new", options: {} }], {});
        throw new Error("keys unreachable");
      });

      const { signedIn, response } = await refresh(request());

      expect(signedIn).toBe(false);
      expect(response.cookies.get("sb-token")?.value).toBe("new");
    });
  });

  it("reads a thrown error as signed out, and logs it", async () => {
    getClaims.mockRejectedValue(new Error("network down"));

    const { signedIn, response } = await refresh();

    expect(signedIn).toBe(false);
    expect(passedOn(response, "x-swistory-path")).toBe("/books?sort=new");
    expect(logged).toHaveBeenCalledOnce();
  });

  it("is signed out, and builds no client, with no Supabase values", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    const { signedIn, response } = await refresh();

    expect(signedIn).toBe(false);
    expect(passedOn(response, "x-swistory-path")).toBe("/books?sort=new");
    expect(createServerClient).not.toHaveBeenCalled();
  });
});
