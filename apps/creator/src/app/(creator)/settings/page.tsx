import type { Metadata } from "next";
import { CreatorShell } from "@/components/creator-shell";
import { requireAccount } from "@/server/gate";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const account = await requireAccount();

  return (
    <CreatorShell account={account}>
      <h1 className="font-display text-4xl leading-tight font-bold">Settings</h1>
    </CreatorShell>
  );
}
