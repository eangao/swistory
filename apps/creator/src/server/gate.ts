import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getClaims, type SessionClaims } from "@swistory/shared/auth/claims";
import { PATH_HEADER } from "@swistory/shared/auth/refresh-session";
import { getDb } from "@swistory/shared/db";
import { accounts } from "@swistory/shared/db/schema";
import { needsConsent } from "@swistory/shared/legal";
import { ensureAccount } from "@swistory/story-engine/store";
import { goTo } from "./go-to";
import { safeNext, withNext } from "./safe-next";

// The proxy is a convenience; this is the authority. Every guarded page, route handler, and
// server action awaits requireAccount() itself, as its first step (gate-coverage.test.ts).

export type Account = typeof accounts.$inferSelect;

// Postgres: foreign key violation.
const NO_SIGN_IN_RECORD = "23503";

/** The codes on an error and on every error under it: Drizzle wraps the driver's. */
export function errorCodes(error: unknown): string[] {
  const codes: string[] = [];
  const seen = new Set<unknown>();
  let current = error;

  while (typeof current === "object" && current !== null && !seen.has(current)) {
    seen.add(current);
    const { code, cause } = current as { code?: unknown; cause?: unknown };
    if (typeof code === "string") codes.push(code);
    current = cause;
  }
  return codes;
}

/** Whether the database refused an account's row because its sign in record no longer exists. */
export function isAccountGone(error: unknown): boolean {
  return errorCodes(error).includes(NO_SIGN_IN_RECORD);
}

async function readAccount(id: string): Promise<Account | undefined> {
  const [account] = await getDb().select().from(accounts).where(eq(accounts.id, id));
  return account;
}

/** The account's row, made if it is missing, or null when the account is gone. Any other failure is thrown. */
export async function findOrMakeAccount({ sub: id, email }: SessionClaims): Promise<Account | null> {
  const existing = await readAccount(id);
  if (existing) return existing;

  if (!email) throw new Error("The session has no email address, so no account can be made");
  try {
    await ensureAccount(getDb(), { id, email });
  } catch (error) {
    if (isAccountGone(error)) return null;
    // Only the code: Drizzle's message quotes the address, and this error gets logged.
    throw new Error(`Making the account failed: ${errorCodes(error)[0] ?? "unknown"}`);
  }

  const made = await readAccount(id);
  if (!made) throw new Error("The account was made but could not be read");
  return made;
}

/** The path and query this request asked for, from the proxy's header. */
export async function requestPath(): Promise<string> {
  return safeNext((await headers()).get(PATH_HEADER));
}

/** The signed in account, whatever it agreed to: for the consent page, its action, and signing out. */
export const getAccount = cache(async (): Promise<Account> => {
  const claims = await getClaims();
  if (!claims) goTo(withNext("/sign-in", await requestPath()));

  // Rendering cannot clear cookies, so a route handler ends the session.
  return (await findOrMakeAccount(claims)) ?? goTo("/auth/ended");
});

/** The signed in account, which has agreed to the current terms and privacy notice. */
export async function requireAccount(): Promise<Account> {
  const account = await getAccount();
  if (needsConsent(account)) goTo(withNext("/consent", await requestPath()));
  return account;
}
