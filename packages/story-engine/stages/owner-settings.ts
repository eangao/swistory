import { accountSettingsSchema, type AccountSettings } from "@swistory/shared/db/account-settings";
import { accounts } from "@swistory/shared/db/schema";
import { eq } from "drizzle-orm";
import type { Book } from "../contract";
import type { PartContext } from "./call";

/** The settings of the book's owner as they are now, since they may change while a job runs. Read them for each try. */
export async function ownerSettings({ deps }: PartContext, book: Book): Promise<AccountSettings> {
  const [owner] = await deps.db.select({ settings: accounts.settings }).from(accounts).where(eq(accounts.id, book.ownerId));
  return accountSettingsSchema.parse(owner?.settings ?? {});
}
