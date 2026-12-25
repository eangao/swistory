export {};

const getClaimsCall = vi.fn();
const makeClient = vi.fn(async () => ({ auth: { getClaims: getClaimsCall } }));
vi.mock("./supabase-server", () => ({ createSupabaseServerClient: () => makeClient() }));

// Loaded afresh each time: the env module keeps its first answer.
async function getClaims() {
  vi.resetModules();
  return (await import("./claims")).getClaims();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getClaims", () => {
  it("returns the account id, the email, and how they signed in", async () => {
    const amr = [{ method: "otp", timestamp: 1 }];
    getClaimsCall.mockResolvedValue({
      data: { claims: { sub: "account-1", email: "grown-up@example.com", amr, role: "authenticated" } },
      error: null,
    });

    await expect(getClaims()).resolves.toEqual({ sub: "account-1", email: "grown-up@example.com", amr });
  });

  it("has a null email when the token carries none", async () => {
    getClaimsCall.mockResolvedValue({ data: { claims: { sub: "account-1" } }, error: null });

    await expect(getClaims()).resolves.toEqual({ sub: "account-1", email: null, amr: undefined });
  });

  it.each([
    ["an error", { data: null, error: { message: "bad token" } }],
    ["no data", { data: null, error: null }],
  ])("is null on %s", async (_case, result) => {
    getClaimsCall.mockResolvedValue(result);

    await expect(getClaims()).resolves.toBeNull();
  });

  it("is null, and builds no client, with no Supabase values", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");

    await expect(getClaims()).resolves.toBeNull();
    expect(makeClient).not.toHaveBeenCalled();
  });
});
