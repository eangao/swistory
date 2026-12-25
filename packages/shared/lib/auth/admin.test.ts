import type { Mock } from "vitest";

const deleteUser = vi.fn();
const createClient: Mock<(...args: unknown[]) => unknown> = vi.fn(() => ({ auth: { admin: { deleteUser } } }));
vi.mock("@supabase/supabase-js", () => ({ createClient: (...args: unknown[]) => createClient(...args) }));

async function getAuthAdmin() {
  vi.resetModules();
  return (await import("./admin")).getAuthAdmin();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getAuthAdmin", () => {
  it("is null with no secret key, and builds no client", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");

    await expect(getAuthAdmin()).resolves.toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it("deletes the sign in record with the secret key, keeping no session", async () => {
    deleteUser.mockResolvedValue({ error: null });

    const admin = await getAuthAdmin();
    await admin?.deleteAccount("account-1");

    expect(createClient).toHaveBeenCalledWith("https://test-project.supabase.co", "sb_secret_test", {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    expect(deleteUser).toHaveBeenCalledWith("account-1");
  });

  it("counts a record that is already gone as deleted", async () => {
    deleteUser.mockResolvedValue({ error: { code: "user_not_found", message: "User not found" } });

    const admin = await getAuthAdmin();

    await expect(admin?.deleteAccount("account-1")).resolves.toBeUndefined();
  });

  it("throws any other error, naming the code and no email address", async () => {
    deleteUser.mockResolvedValue({
      error: { code: "unexpected_failure", message: "grown-up@example.com could not be deleted" },
    });

    const admin = await getAuthAdmin();
    const failure = await admin?.deleteAccount("account-1").catch((error: Error) => error.message);

    expect(failure).toContain("unexpected_failure");
    expect(failure).not.toContain("@");
  });
});
