import type { Db } from "@swistory/shared/db";
import { accounts } from "@swistory/shared/db/schema";

/** Makes the account's row if it is missing; the id is the Supabase Auth user's. Called at sign in (item 3). */
export async function ensureAccount(db: Db, { id, email }: { id: string; email: string }): Promise<void> {
  await db.insert(accounts).values({ id, email }).onConflictDoNothing({ target: accounts.id });
}
