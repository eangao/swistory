import { redirectFrom } from "@/testing/navigation";
import { GET } from "./route";

const finishGoogleSignIn = vi.fn();
vi.mock("@swistory/shared/auth/google", () => ({
  finishGoogleSignIn: (...args: unknown[]) => finishGoogleSignIn(...args),
}));
vi.mock("next/navigation", () => import("@/testing/navigation"));

const logged = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  logged.mockClear();
  finishGoogleSignIn.mockReset().mockResolvedValue(true);
});

const back = (query: string) =>
  redirectFrom(() => GET(new Request(`https://creator.example.com/auth/callback?${query}`)));

const failed = (code: string, next = "%2Fsettings") => `/sign-in?next=${next}&error=${code}`;

describe("Google's return", () => {
  it.each([
    ["%2Fsettings", "/settings"],
    ["%2F%2Fevil.com", "/books"],
    ["", "/books"],
  ])("swaps the code and goes on from %j", async (next, path) => {
    expect(await back(`code=abc&next=${next}`)).toBe(path);
    expect(finishGoogleSignIn).toHaveBeenCalledWith("abc");
  });

  it("takes access_denied as cancelled, and logs nothing", async () => {
    expect(await back("error=access_denied&next=%2Fsettings")).toBe(failed("google_cancelled"));
    expect(finishGoogleSignIn).not.toHaveBeenCalled();
    expect(logged).not.toHaveBeenCalled();
  });

  it.each(["error=server_error", "error_code=unexpected_failure"])("takes %s as a failure, and logs it", async (query) => {
    expect(await back(`${query}&code=abc&next=%2Fsettings`)).toBe(failed("google_failed"));
    expect(finishGoogleSignIn).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledOnce();
  });

  it("logs the code alone, and nothing that only looks like one", async () => {
    await back("error=server_error&error_code=bad_oauth_state&error_description=secret-token+a%40example.com");
    await back(`error=${encodeURIComponent("a@example.com and more")}`);

    expect(logged.mock.calls.map((call) => (call[1] as { code: string }).code)).toEqual(["bad_oauth_state", "unknown"]);
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/secret-token|example\.com/);
  });

  it("is a failure with no code at all", async () => {
    expect(await back("next=%2Fsettings")).toBe(failed("google_failed"));
    expect(finishGoogleSignIn).not.toHaveBeenCalled();
  });

  it("is a failure when the code cannot be swapped", async () => {
    finishGoogleSignIn.mockResolvedValue(false);

    expect(await back("code=used&next=%2Fsettings")).toBe(failed("google_failed"));
    expect(await back("code=used")).toBe(failed("google_failed", "%2Fbooks"));
  });
});
