/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Menu, MenuContent, MenuItem, MenuLinkItem, MenuTrigger } from "./menu";

afterEach(cleanup);

function AccountMenu({ onSignOut = () => {} }: { onSignOut?: () => void }) {
  return (
    <Menu>
      <MenuTrigger>Account</MenuTrigger>
      <MenuContent className="min-w-60">
        <MenuLinkItem href="#settings">Settings</MenuLinkItem>
        <MenuLinkItem render={<a href="#books" data-router="yes" />}>My books</MenuLinkItem>
        <MenuItem className="bg-swi-ground" onClick={onSignOut}>
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

describe("Menu", () => {
  it("opens by press and closes on Escape", async () => {
    render(<AccountMenu />);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByRole("menu")).toHaveClass("min-w-60");

    await userEvent.keyboard("{Escape}");
    await closed();
    await waitFor(() => expect(screen.getByRole("button", { name: "Account" })).toHaveFocus());
  });

  it("opens and moves by keyboard", async () => {
    render(<AccountMenu />);

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveFocus());

    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "My books" })).toHaveFocus());
  });

  it("outlines the item the keyboard is on, since the fill alone is too faint to see", async () => {
    render(<AccountMenu />);

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    for (const item of await screen.findAllByRole("menuitem")) {
      expect(item).toHaveClass(
        "focus-visible:outline-solid",
        "focus-visible:outline-2",
        "focus-visible:-outline-offset-2",
        "focus-visible:outline-swi-primary",
        "data-highlighted:bg-swi-track",
      );
    }
  });

  it("runs an item once and closes", async () => {
    const onSignOut = vi.fn();
    render(<AccountMenu onSignOut={onSignOut} />);

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    expect(onSignOut).toHaveBeenCalledTimes(1);
    await closed();
  });

  it("has link items that are links, by href or by the router's own element, and closes on one", async () => {
    render(<AccountMenu />);
    await userEvent.click(screen.getByRole("button", { name: "Account" }));

    const settings = await screen.findByRole("menuitem", { name: "Settings" });
    expect(settings.tagName).toBe("A");
    expect(settings).toHaveAttribute("href", "#settings");
    const books = screen.getByRole("menuitem", { name: "My books" });
    expect(books).toHaveAttribute("href", "#books");
    expect(books).toHaveAttribute("data-router", "yes");

    await userEvent.click(books);
    await closed();
  });

  it("has a trigger and items a finger can press", async () => {
    render(<AccountMenu />);
    const trigger = screen.getByRole("button", { name: "Account" });
    expect(trigger).toHaveClass("min-h-swi-touch", "focus-visible:outline-solid");

    await userEvent.click(trigger);

    for (const item of await screen.findAllByRole("menuitem")) {
      expect(item).toHaveClass("min-h-swi-touch");
    }
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toHaveClass("bg-swi-ground");
  });
});
