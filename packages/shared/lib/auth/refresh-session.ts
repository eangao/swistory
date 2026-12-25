import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { clientEnv, supabaseConfigured } from "../env";
import { logAuthFailure } from "./log-failure";

/** The request header that tells a page which path and query it was asked for. */
export const PATH_HEADER = "x-swistory-path";

/**
 * For the proxy: renews the session on the request's cookies. `response` passes the request on;
 * a redirect must come from `redirectTo`, or the renewed session is lost.
 */
export async function refreshSession(request: NextRequest) {
  const cookiesToSet = new Map<string, { value: string; options: CookieOptions }>();
  const headersToSet: Record<string, string> = {};
  let signedIn = false;

  if (supabaseConfigured()) {
    try {
      const env = clientEnv();
      const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(cookies, headers) {
            for (const { name, value, options } of cookies) {
              // On the request too, so the page behind the proxy reads the renewed session.
              request.cookies.set(name, value);
              cookiesToSet.set(name, { value, options });
            }
            Object.assign(headersToSet, headers);
          },
        },
      });
      const { data, error } = await supabase.auth.getClaims();
      signedIn = !error && Boolean(data);
    } catch (error) {
      // The proxy runs on every page: an unreachable auth server must not take them all down.
      logAuthFailure("Refreshing the session", error);
    }
  }

  function withSession(response: NextResponse) {
    for (const [name, { value, options }] of cookiesToSet) response.cookies.set(name, value, options);
    for (const [name, value] of Object.entries(headersToSet)) response.headers.set(name, value);
    return response;
  }

  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);

  return {
    signedIn,
    response: withSession(NextResponse.next({ request: { headers } })),
    redirectTo: (url: URL, status: 303 | 307 = 307) => withSession(NextResponse.redirect(url, status)),
  };
}
