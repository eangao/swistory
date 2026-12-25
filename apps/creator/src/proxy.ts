import type { NextRequest } from "next/server";
import { refreshSession } from "@swistory/shared/auth/refresh-session";
import { isPublicPath } from "@/server/public-paths";
import { safeNext, withNext } from "@/server/safe-next";

/** Renews the session and sends signed out visits to sign in. The gate (server/gate.ts) is the authority. */
export async function proxy(request: NextRequest) {
  const { signedIn, response, redirectTo } = await refreshSession(request);
  const { pathname, search, searchParams } = request.nextUrl;
  const isRead = request.method === "GET" || request.method === "HEAD";

  // A redirect here would break the action's reply on the page; its own gate answers instead.
  if (request.method === "POST" && request.headers.has("next-action")) return response;

  // Only a read, so a form posted from another tab still finishes.
  if (signedIn && isRead && pathname === "/sign-in") {
    return redirectTo(new URL(safeNext(searchParams.get("next")), request.url));
  }

  if (!signedIn && !isPublicPath(pathname)) {
    // 303 turns a post into a GET; 307 would post the form to sign in.
    return redirectTo(new URL(withNext("/sign-in", `${pathname}${search}`), request.url), isRead ? 307 : 303);
  }

  return response;
}

export const config = {
  // Next's own files and the icon. A page's address may hold a dot, so no other file is skipped.
  matcher: ["/((?!_next/|favicon\\.ico$).*)"],
};
