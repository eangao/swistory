/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConsentForm } from "@/components/consent-form";
import { Boundary } from "@/testing/boundary";
import ConsentPage from "./page";

const getAccount = vi.fn();
const acceptConsent = vi.fn();
vi.mock("@/server/gate", () => ({ getAccount: () => getAccount() }));
vi.mock("@/server/consent-actions", () => ({ acceptConsent: (...args: unknown[]) => acceptConsent(...args) }));
vi.mock("@/server/session-actions", () => ({ signOut: vi.fn() }));
// The page's own redirect is the readable stand in; the form is given Next's rethrow.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  ...(await import("@/testing/navigation")),
}));

const { TERMS_VERSION, PRIVACY_VERSION } = await import("@swistory/shared/legal");
const { redirectFrom } = await import("@/testing/navigation");

afterEach(cleanup);
beforeEach(() => {
  getAccount.mockResolvedValue({ termsVersion: null, privacyVersion: null });
  acceptConsent.mockReset().mockResolvedValue(null);
});

const page = (next?: string) => ConsentPage({ searchParams: Promise.resolve(next ? { next } : {}) });
const terms = () => screen.getByRole("checkbox", { name: "I am 18 or older and I agree to the Terms" });
const privacy = () => screen.getByRole("checkbox", { name: "I agree to the Privacy Notice" });
const carryOn = () => screen.getByRole("button", { name: "Continue" });
const sent = (call: number) => Object.fromEntries(acceptConsent.mock.calls[call]![1] as FormData);

describe("the consent page", () => {
  it("shows two unticked boxes, and Continue only once both are ticked", async () => {
    render(await page());

    expect(terms()).not.toBeChecked();
    expect(privacy()).not.toBeChecked();
    expect(carryOn()).toBeDisabled();

    await userEvent.click(terms());
    expect(carryOn()).toBeDisabled();

    await userEvent.click(privacy());
    expect(carryOn()).toBeEnabled();

    await userEvent.click(terms());
    expect(carryOn()).toBeDisabled();
  });

  it.each([
    ["Terms", "/terms"],
    ["Privacy Notice", "/privacy"],
  ])("opens the %s in a new tab, without ticking the box", async (name, href) => {
    render(await page());

    const link = screen.getByRole("link", { name });
    expect(link).toHaveAttribute("href", href);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");

    // fireEvent, not userEvent: userEvent ticks the box even for a link, which no browser does.
    fireEvent.click(link);
    for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
  });

  it("has a way to sign out, in a form of its own", async () => {
    render(await page());

    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(signOut).toHaveAttribute("type", "submit");
    expect(signOut.closest("form")).not.toBe(carryOn().closest("form"));
  });

  it("has a way to delete the account without agreeing", async () => {
    render(await page());

    expect(screen.getByRole("link", { name: "Delete my account and books instead" })).toHaveAttribute("href", "/consent/delete");
  });

  it.each([
    ["terms", { termsVersion: null, privacyVersion: PRIVACY_VERSION }, terms],
    ["privacy", { termsVersion: TERMS_VERSION, privacyVersion: "2000-01-01" }, privacy],
  ])("shows only the %s box when only that is outstanding", async (_, account, box) => {
    getAccount.mockResolvedValue(account);
    render(await page());

    expect(screen.getAllByRole("checkbox")).toEqual([box()]);
    await userEvent.click(box());
    expect(carryOn()).toBeEnabled();
  });

  it.each([
    ["/settings", "/settings"],
    [undefined, "/books"],
    ["//evil.com", "/books"],
  ])("goes on to %s when nothing is outstanding", async (next, path) => {
    getAccount.mockResolvedValue({ termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION });

    expect(await redirectFrom(() => page(next))).toBe(path);
  });

  it("keeps the ticks and the return path through a failed try", async () => {
    acceptConsent.mockResolvedValue({ error: "We could not save your answer. Try again." });
    render(await page("/settings"));
    await userEvent.click(terms());
    await userEvent.click(privacy());

    await userEvent.click(carryOn());
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not save your answer. Try again.");
    await waitFor(() => expect(carryOn()).toBeEnabled());
    await userEvent.click(carryOn());

    await waitFor(() => expect(acceptConsent).toHaveBeenCalledTimes(2));
    const fields = { terms: "on", privacy: "on", next: "/settings" };
    const versions = { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION };
    for (const call of [0, 1]) expect(sent(call)).toEqual({ ...fields, ...versions });
    expect(terms()).toBeChecked();
    expect(privacy()).toBeChecked();
  });

  it("says so, and keeps the ticks, when the answer never arrives", async () => {
    acceptConsent.mockRejectedValue(new TypeError("Failed to fetch"));
    render(await page());
    await userEvent.click(terms());
    await userEvent.click(privacy());

    await userEvent.click(carryOn());

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not save your answer. Try again.");
    expect(terms()).toBeChecked();
    expect(privacy()).toBeChecked();
    await waitFor(() => expect(carryOn()).toBeEnabled());
  });

  it("leaves a redirect to Next", async () => {
    const { redirect: real } = await vi.importActual<typeof import("next/navigation")>("next/navigation");
    acceptConsent.mockImplementation(async () => real("/books"));
    const caught = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Boundary caught={caught}>{await page()}</Boundary>);
    await userEvent.click(terms());
    await userEvent.click(privacy());

    await userEvent.click(carryOn());

    await waitFor(() => expect(caught).toHaveBeenCalled());
    expect(caught.mock.calls[0]![0]).toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    log.mockRestore();
  });

  it("unticks a box whose document changed, so it is read again", async () => {
    const versions = { terms: "2026-01-01", privacy: "2026-01-01" };
    const { rerender } = render(<ConsentForm documents={["terms", "privacy"]} versions={versions} next="/books" />);
    await userEvent.click(terms());
    await userEvent.click(privacy());

    rerender(<ConsentForm documents={["terms", "privacy"]} versions={{ ...versions, terms: "2026-02-02" }} next="/books" />);

    expect(terms()).not.toBeChecked();
    expect(privacy()).toBeChecked();
    expect(carryOn()).toBeDisabled();
  });
});
