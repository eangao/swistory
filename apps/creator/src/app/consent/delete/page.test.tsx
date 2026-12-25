/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import DeletePage from "./page";

const getAccount = vi.fn();
vi.mock("@/server/gate", () => ({ getAccount: () => getAccount() }));
vi.mock("@/server/delete-account-actions", () => ({ deleteAccount: vi.fn(), signInAgain: vi.fn() }));

afterEach(cleanup);

it("lets somebody who has not agreed to the terms delete their account, or go back", async () => {
  getAccount.mockResolvedValue({ email: "parent@example.com", termsVersion: null, privacyVersion: null });
  render(await DeletePage());

  expect(screen.getByRole("heading", { level: 1, name: "Delete your account" })).toBeInTheDocument();
  expect(screen.getByText("Signed in as parent@example.com.", { exact: false })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete my account and books" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go back" })).toHaveAttribute("href", "/consent");
});
