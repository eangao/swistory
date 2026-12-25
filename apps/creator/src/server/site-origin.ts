import "server-only";
import { clientEnv, vercelEnv } from "@swistory/shared/env";

/** This site's address with no trailing slash. A preview uses its branch's address. */
export function siteOrigin(): string {
  const { VERCEL_ENV, VERCEL_BRANCH_URL } = vercelEnv();
  if (VERCEL_ENV === "preview" && VERCEL_BRANCH_URL) return `https://${VERCEL_BRANCH_URL}`;

  return clientEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
}
