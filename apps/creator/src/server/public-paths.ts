/**
 * The addresses that open with no session. Every other one is guarded, so a page somebody forgets
 * to list is closed, not open. An address ending in "/*" covers everything under it.
 */
export const PUBLIC_PATHS: readonly string[] = [
  "/",
  "/terms",
  "/privacy",
  "/sample",
  "/sample-files/*",
  "/sign-in",
  "/auth/callback",
  "/auth/ended",
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) =>
    path.endsWith("/*") ? pathname.startsWith(path.slice(0, -1)) : pathname === path,
  );
}
