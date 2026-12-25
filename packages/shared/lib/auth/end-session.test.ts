import type { MockInstance } from "vitest";
import { endSession } from "./end-session";

const signOut = vi.fn();
vi.mock("./supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut } }),
}));

const cookieStore = {
  getAll: vi.fn(() => [
    { name: "sb-project-auth-token.0", value: "a" },
    { name: "sb-project-auth-token.1", value: "b" },
    { name: "theme", value: "light" },
    { name: "not-sb-cookie", value: "c" },
  ]),
  delete: vi.fn(),
};
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

let logged: MockInstance;

beforeEach(() => {
  vi.clearAllMocks();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  logged.mockRestore();
});

const deleted = () => cookieStore.delete.mock.calls.map(([name]) => name);
const sessionCookies = ["sb-project-auth-token.0", "sb-project-auth-token.1"];

describe("endSession", () => {
  it("signs out this device only, then deletes the session cookies and no other", async () => {
    signOut.mockResolvedValue({ error: null });

    await endSession();

    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(deleted()).toEqual(sessionCookies);
  });

  it("still deletes the cookies when the sign out returns an error", async () => {
    signOut.mockResolvedValue({ error: { code: "user_not_found", message: "gone" } });

    await endSession();

    expect(deleted()).toEqual(sessionCookies);
    expect(logged).toHaveBeenCalledOnce();
  });

  it("still deletes the cookies when the sign out throws", async () => {
    signOut.mockRejectedValue(new Error("network down"));

    await endSession();

    expect(deleted()).toEqual(sessionCookies);
    expect(logged).toHaveBeenCalledOnce();
  });
});
