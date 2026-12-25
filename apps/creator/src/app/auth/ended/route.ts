import { getClaims } from "@swistory/shared/auth/claims";
import { endSession } from "@swistory/shared/auth/end-session";
import { findOrMakeAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";
import { HOME } from "@/server/safe-next";

/**
 * Ends the session of an account that was deleted, which a page cannot do. It checks for itself,
 * so a link to it signs out nobody whose account is fine.
 */
export async function GET() {
  const claims = await getClaims();
  if (!claims) goTo("/sign-in");
  if (await findOrMakeAccount(claims)) goTo(HOME);

  await endSession();
  goTo("/sign-in?notice=account_missing");
}
