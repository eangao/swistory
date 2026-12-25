import type { MockInstance } from "vitest";
import { finishGoogleSignIn, startGoogleSignIn } from "./google";

const signInWithOAuth = vi.fn();
const exchangeCodeForSession = vi.fn();
vi.mock("./supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signInWithOAuth, exchangeCodeForSession } }),
}));

const redirectTo = "http://localhost:3000/auth/callback";
let logged: MockInstance;

beforeEach(() => {
  vi.clearAllMocks();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

describe("startGoogleSignIn", () => {
  it("returns Google's address without sending anyone there", async () => {
    signInWithOAuth.mockResolvedValue({ data: { url: "https://accounts.example.com/o" }, error: null });

    await expect(startGoogleSignIn({ redirectTo })).resolves.toEqual({ url: "https://accounts.example.com/o" });
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
  });

  it.each([
    ["an error", { data: { url: null }, error: { code: "provider_disabled", message: "off" } }],
    ["no address", { data: { url: null }, error: null }],
  ])("is null on %s, and logs it", async (_case, result) => {
    signInWithOAuth.mockResolvedValue(result);

    await expect(startGoogleSignIn({ redirectTo })).resolves.toBeNull();
    expect(logged).toHaveBeenCalledOnce();
  });

  it("is null when the call throws", async () => {
    signInWithOAuth.mockRejectedValue(new Error("network down"));

    await expect(startGoogleSignIn({ redirectTo })).resolves.toBeNull();
    expect(logged).toHaveBeenCalledOnce();
  });
});

describe("finishGoogleSignIn", () => {
  it("swaps the code for a session", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });

    await expect(finishGoogleSignIn("the-code")).resolves.toBe(true);
    expect(exchangeCodeForSession).toHaveBeenCalledWith("the-code");
  });

  it("is false on an error, and logs it", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { code: "bad_code_verifier", message: "no" } });

    await expect(finishGoogleSignIn("the-code")).resolves.toBe(false);
    expect(logged).toHaveBeenCalledOnce();
    expect(JSON.stringify(logged.mock.calls)).not.toContain("the-code");
  });

  it("is false when the call throws", async () => {
    exchangeCodeForSession.mockRejectedValue(new Error("network down"));

    await expect(finishGoogleSignIn("the-code")).resolves.toBe(false);
    expect(logged).toHaveBeenCalledOnce();
  });
});
