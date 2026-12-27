/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from "@testing-library/react";
import { Component, startTransition, useState, type ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { DeleteDraft } from "./delete-draft";

const deleteDraft = vi.fn();
vi.mock("@/server/create-actions", () => ({ deleteDraft: (input: unknown) => deleteDraft(input) }));

const rethrow = vi.fn();
vi.mock("next/navigation", () => ({ unstable_rethrow: (error: unknown) => rethrow(error) }));

const id = "0b1f4a52-7b1e-4f0e-9a3d-2f7c1d9e5a10";
const words = "the lost sheep story";

const opener = () => screen.getByRole("button", { name: `Delete: ${words}` });
const question = () => screen.getByText("Delete this draft? This cannot be undone.");
const confirm = () => screen.getByRole("button", { name: "Delete" });
const keep = () => screen.getByRole("button", { name: "Keep it" });

async function open() {
  render(
    <>
      <h1 id="my-books" tabIndex={-1}>
        My books
      </h1>
      <DeleteDraft bookId={id} words={words} />
    </>,
  );
  await userEvent.click(opener());
}
async function press(answer: string) {
  deleteDraft.mockResolvedValue({ status: answer });
  await open();
  await userEvent.click(confirm());
}

beforeEach(() => {
  deleteDraft.mockReset();
  rethrow.mockReset();
});
afterEach(cleanup);

describe("deleting a draft", () => {
  it("asks first, in place, and names the draft by its words", async () => {
    await open();

    expect(question()).toHaveFocus();
    expect(question()).toHaveAccessibleDescription(words);
    expect(screen.getByText(words)).toHaveClass("wrap-anywhere");
    expect(confirm()).toBeInTheDocument();
    expect(keep()).toBeInTheDocument();
    expect(deleteDraft).not.toHaveBeenCalled();
  });

  it("closes on Keep it and gives focus back to the first button", async () => {
    await open();
    await userEvent.click(keep());

    expect(screen.queryByText("Delete this draft? This cannot be undone.")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
    expect(deleteDraft).not.toHaveBeenCalled();
  });

  it("does not take focus before it is asked", () => {
    render(<DeleteDraft bookId={id} words={words} />);

    expect(opener()).not.toHaveFocus();
  });

  it("sends one call for one press, with the button off while it works", async () => {
    let answer!: (result: unknown) => void;
    deleteDraft.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await open();
    await userEvent.click(confirm());

    expect(confirm()).toHaveAttribute("aria-disabled", "true");
    expect(confirm()).toHaveFocus();
    expect(keep()).toBeDisabled();
    await userEvent.click(confirm());
    expect(deleteDraft).toHaveBeenCalledExactlyOnceWith({ bookId: id });

    await act(async () => answer({ status: "error" }));
    expect(confirm()).not.toHaveAttribute("aria-disabled", "true");
  });

  it("does not hold up a link while it works", async () => {
    let answer!: (result: unknown) => void;
    deleteDraft.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    // Next's navigation is a transition too.
    function Elsewhere() {
      const [place, setPlace] = useState("Leave");
      return <button onClick={() => startTransition(() => setPlace("Left"))}>{place}</button>;
    }
    render(<Elsewhere />);
    await open();
    await userEvent.click(confirm());
    await userEvent.click(screen.getByRole("button", { name: "Leave" }));

    expect(screen.getByRole("button", { name: "Left" })).toBeInTheDocument();
    await act(async () => answer({ status: "error" }));
  });

  it("moves focus to the page's heading once the draft is gone, and takes no second press", async () => {
    await press("deleted");

    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(confirm());
    expect(deleteDraft).toHaveBeenCalledOnce();
  });

  it.each([
    ["gone", "This draft is already gone."],
    ["started", "This book has already been started, so it cannot be deleted here."],
    ["error", "We could not delete that. Try again."],
  ])("says %s", async (status, message) => {
    await press(status);

    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("says so when no answer comes back, after offering the error to Next", async () => {
    const lost = new TypeError("Failed to fetch");
    deleteDraft.mockRejectedValue(lost);
    await open();
    await userEvent.click(confirm());

    expect(rethrow).toHaveBeenCalledExactlyOnceWith(lost);
    expect(screen.getByRole("alert")).toHaveTextContent("We could not delete that. Try again.");
  });

  it("passes a redirect on to Next", async () => {
    // unstable_rethrow throws what is Next's own, so nothing is said over the redirect.
    const redirect = new Error("NEXT_REDIRECT");
    rethrow.mockImplementation((error) => {
      throw error;
    });
    deleteDraft.mockRejectedValue(redirect);
    const caught = vi.fn();
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      override state = { failed: false };
      static getDerivedStateFromError = () => ({ failed: true });
      override componentDidCatch = (error: unknown) => caught(error);
      override render = () => (this.state.failed ? null : this.props.children);
    }
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary>
        <DeleteDraft bookId={id} words={words} />
      </Boundary>,
    );
    await userEvent.click(opener());
    await userEvent.click(confirm());

    expect(caught).toHaveBeenCalledExactlyOnceWith(redirect);
    quiet.mockRestore();
  });
});
