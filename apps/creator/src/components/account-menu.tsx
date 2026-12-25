"use client";

import { startTransition } from "react";
import Link from "next/link";
import { Menu as MenuIcon } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuLinkItem, MenuTrigger } from "@swistory/ui/components/menu";
import { signOut } from "@/server/session-actions";

export function AccountMenu() {
  return (
    <Menu>
      <MenuTrigger aria-label="Menu" className="min-w-swi-touch px-2">
        <MenuIcon aria-hidden="true" />
      </MenuTrigger>
      <MenuContent>
        <MenuLinkItem render={<Link href="/books" />}>My books</MenuLinkItem>
        <MenuLinkItem render={<Link href="/settings" />}>Settings</MenuLinkItem>
        {/* In a transition, so the router follows the action's redirect. */}
        <MenuItem onClick={() => startTransition(async () => void (await signOut()))}>Sign out</MenuItem>
      </MenuContent>
    </Menu>
  );
}
