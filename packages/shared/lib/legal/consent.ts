import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { accounts, consentEvents } from "../db/schema";
import { consentDocument, type ConsentDocument } from "../db/values";
import { PRIVACY_VERSION, TERMS_VERSION } from "./versions";

/** The versions an account has accepted, null where it has accepted none. */
export type ConsentState = { termsVersion: string | null; privacyVersion: string | null };

// A user agent is whatever the browser sends, so it is not trusted to be short.
const USER_AGENT_LIMIT = 512;

const differing = (account: ConsentState, current: Record<ConsentDocument, string>) => {
  const accepted = { terms: account.termsVersion, privacy: account.privacyVersion };
  return consentDocument.options.filter((document) => accepted[document] !== current[document]);
};

/** The documents still to be accepted at their current version, terms first. */
export const outstandingConsent = (account: ConsentState): ConsentDocument[] =>
  differing(account, { terms: TERMS_VERSION, privacy: PRIVACY_VERSION });

export const needsConsent = (account: ConsentState): boolean => outstandingConsent(account).length > 0;

/** Records an acceptance of both documents. Returns the ones that got a new event. */
export async function recordConsent(
  db: Db,
  input: { accountId: string; termsVersion: string; privacyVersion: string; userAgent: string | null },
): Promise<ConsentDocument[]> {
  const { accountId } = input;
  const current = { terms: input.termsVersion, privacy: input.privacyVersion };
  const userAgent = input.userAgent?.slice(0, USER_AGENT_LIMIT) ?? null;

  return db.transaction(async (tx) => {
    // Locked so that two presses cannot both read the old versions.
    const [account] = await tx
      .select({ termsVersion: accounts.termsVersion, privacyVersion: accounts.privacyVersion })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .for("update");
    if (!account) throw new Error("No such account");

    const added: ConsentDocument[] = [];
    for (const document of differing(account, current)) {
      const version = current[document];
      const events = await tx
        .insert(consentEvents)
        .values({ accountId, document, version, userAgent })
        .onConflictDoNothing()
        .returning({ id: consentEvents.id });
      if (events.length > 0) added.push(document);

      const acceptedAt = new Date();
      await tx
        .update(accounts)
        .set(
          document === "terms"
            ? { termsVersion: version, termsAcceptedAt: acceptedAt }
            : { privacyVersion: version, privacyAcceptedAt: acceptedAt },
        )
        .where(eq(accounts.id, accountId));
    }
    return added;
  });
}
