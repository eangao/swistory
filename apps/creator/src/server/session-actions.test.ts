import { redirectFrom } from "@/testing/navigation";
import { signOut } from "./session-actions";

const calls: string[] = [];
const getAccount = vi.fn();
vi.mock("./gate", () => ({ getAccount: () => getAccount() }));
vi.mock("@swistory/shared/auth/end-session", () => ({
  endSession: async () => {
    calls.push("endSession");
  },
}));
vi.mock("next/navigation", () => import("@/testing/navigation"));

beforeEach(() => {
  calls.length = 0;
  getAccount.mockReset().mockImplementation(async () => calls.push("getAccount"));
});

describe("signOut", () => {
  it("ends the session and goes to the landing page", async () => {
    expect(await redirectFrom(signOut)).toBe("/");
    expect(calls).toEqual(["getAccount", "endSession"]);
  });

  it("does nothing past the gate when the gate turns the press away", async () => {
    getAccount.mockRejectedValue(new Error("turned away"));

    await expect(signOut()).rejects.toThrow("turned away");
    expect(calls).toEqual([]);
  });
});
