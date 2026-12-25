"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@swistory/shared/db";
import { accountSettingsSchema, type AccountSettings } from "@swistory/shared/db/account-settings";
import { accounts } from "@swistory/shared/db/schema";
import { JESUS_CHOICES, VOICE_CHOICES } from "@/lib/setting-choices";
import { errorCodes, requireAccount } from "./gate";

export type SettingChange = { field: keyof AccountSettings; value: unknown };

const changeSchema = z.object({ field: accountSettingsSchema.keyof(), value: z.unknown() });

/** The one field to write, or null when the change is not one Settings offers. */
function readChange(input: unknown): Partial<AccountSettings> | null {
  const change = changeSchema.safeParse(input);
  if (!change.success) return null;
  const { field } = change.data;

  // Without its default, which would turn a missing value into a real one.
  const value = accountSettingsSchema.shape[field].unwrap().safeParse(change.data.value);
  if (!value.success) return null;

  const offered = (list: readonly { id: string }[]) => list.some(({ id }) => id === value.data);
  if (field === "voiceId" && !offered(VOICE_CHOICES)) return null;
  if (field === "jesusDepiction" && !offered(JESUS_CHOICES)) return null;
  return { [field]: value.data };
}

/** Saves one setting and leaves the others as they are. */
export async function saveSetting(input: SettingChange): Promise<{ status: "saved" } | { status: "error" }> {
  const { id } = await requireAccount();
  const change = readChange(input);
  if (!change) return { status: "error" };

  try {
    await getDb().transaction(async (tx) => {
      // Locked, so two changes at once cannot each put the other's old value back.
      const [row] = await tx.select({ settings: accounts.settings }).from(accounts).where(eq(accounts.id, id)).for("update");
      if (!row) throw new Error("The account is gone");
      await tx
        .update(accounts)
        .set({ settings: { ...accountSettingsSchema.parse(row.settings), ...change } })
        .where(eq(accounts.id, id));
    });
  } catch (error) {
    // Only the code: Drizzle's message quotes the values of the query.
    console.error("Saving a setting failed:", errorCodes(error)[0] ?? "unknown");
    return { status: "error" };
  }

  // The browser keeps a page it has shown, and Back would bring the old choice with it.
  revalidatePath("/settings");
  return { status: "saved" };
}
