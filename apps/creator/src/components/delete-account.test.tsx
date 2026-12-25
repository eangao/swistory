/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeleteAccount } from "./delete-account";

const deleteAccount = vi.fn();
const signInAgain = vi.fn();
vi.mock("@/server/delete-account-actions", () => ({
  deleteAccount: (input: unknown) => deleteAccount(input),
  signInAgain: () => signInAgain(),
}));

const opener = () => screen.getByRole("button", { name: "Delete my account and books" });
const email = () => screen.getByRole("textbox", { name: "Type your email to confirm" });
const confirm = () => screen.getByRole("button", { name: "Delete everything" });

async function open() {
  render(<DeleteAccount />);
  await userEvent.click(opener());
}
async function press(typed = "parent@example.com") {
  await userEvent.type(email(), typed);
  await userEvent.click(confirm());
}

beforeEach(() => {
  deleteAccount.mockReset();
  signInAgain.mockReset();
});
afterEach(cleanup);

describe("DeleteAccount", () => {
  it("asks first: what goes, what stays, and the email", async () => {
    await open();

    expect(screen.getByRole("heading", { level: 3, name: "Delete your account and books?" })).toHaveFocus();
    expect(screen.getByText("your account, every book, and its pictures and sound.", { exact: false })).toHaveTextContent(
      "What goes: your account, every book, and its pictures and sound. You cannot get them back.",
    );
    expect(screen.getByText("a record of payments, with your name removed.", { exact: false })).toHaveTextContent(
      "What stays: a record of payments, with your name removed.",
    );
    expect(email()).toHaveValue("");
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("closes on Keep my account, forgets what was typed, and gives focus back", async () => {
    await open();
    await userEvent.type(email(), "parent");
    await userEvent.click(screen.getByRole("button", { name: "Keep my account" }));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
    expect(deleteAccount).not.toHaveBeenCalled();

    await userEvent.click(opener());
    expect(email()).toHaveValue("");
  });

  it("sends the email as typed", async () => {
    deleteAccount.mockResolvedValue({ status: "error", code: "failed" });
    await open();
    await press();

    expect(deleteAccount).toHaveBeenCalledExactlyOnceWith({ email: "parent@example.com" });
  });

  it("says an email that does not match beside its field", async () => {
    deleteAccount.mockResolvedValue({ status: "error", code: "email_mismatch" });
    await open();
    await press("other@example.com");

    expect(email()).toBeInvalid();
    expect(email()).toHaveAccessibleDescription("That does not match your email.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it.each([
    ["not_switched_on", "Deleting is not switched on here."],
    ["still_making", "Something is still being made. Wait for it to finish, then delete."],
    ["failed", "We could not delete everything. Try again."],
  ])("says %s, and leaves the button to press again", async (code, message) => {
    deleteAccount.mockResolvedValue({ status: "error", code });
    await open();
    await press();

    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: "Sign in again" })).not.toBeInTheDocument();
    expect(confirm()).toHaveFocus();

    await userEvent.click(confirm());
    expect(deleteAccount).toHaveBeenCalledTimes(2);
  });

  it("offers a new sign in when the last one is old", async () => {
    deleteAccount.mockResolvedValue({ status: "error", code: "sign_in_again" });
    await open();
    await press();

    expect(screen.getByRole("alert")).toHaveTextContent("For your safety, sign in again and then delete.");
    await userEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(signInAgain).toHaveBeenCalledOnce();
  });

  it("says so when signing out for it gets no answer, and can be pressed again", async () => {
    deleteAccount.mockResolvedValue({ status: "error", code: "sign_in_again" });
    signInAgain.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await open();
    await press();
    const again = () => screen.getByRole("button", { name: "Sign in again" });
    await userEvent.click(again());

    expect(screen.getByText("We could not sign you out. Try again.")).toHaveAttribute("role", "alert");
    expect(again()).toHaveFocus();

    await userEvent.click(again());
    expect(signInAgain).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("We could not sign you out. Try again.")).not.toBeInTheDocument();
  });

  it("says so when no answer comes back at all", async () => {
    deleteAccount.mockRejectedValue(new TypeError("Failed to fetch"));
    await open();
    await press();

    expect(screen.getByRole("alert")).toHaveTextContent("We could not delete everything. Try again.");
  });

  it("while it runs, says so, keeps focus, and takes no second press", async () => {
    let answer!: (result: unknown) => void;
    deleteAccount.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await open();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await press();

    expect(screen.getByRole("status")).toHaveTextContent("Deleting everything. Keep this page open.");
    expect(confirm()).toHaveFocus();
    expect(confirm()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Keep my account" })).toBeDisabled();
    await userEvent.click(confirm());
    await userEvent.type(email(), "{enter}");
    expect(deleteAccount).toHaveBeenCalledOnce();

    await act(async () => answer({ status: "error", code: "failed" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
