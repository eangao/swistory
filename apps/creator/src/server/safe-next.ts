/** My books: where a signed in grown-up lands. */
export const HOME = "/books";

const BASE = "https://base.invalid";
const LIMIT = 2048;

/**
 * A path inside this app, or HOME. The parsed path is what is checked and returned, because a
 * browser reads "/.//evil.com" and "/<tab>/evil.com" as another site, however local they look.
 */
export function safeNext(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > LIMIT) return HOME;
  if (!raw.startsWith("/") || raw.includes("\\") || !URL.canParse(raw, BASE)) return HOME;

  const { origin, pathname, search, hash } = new URL(raw, BASE);
  if (origin !== BASE || pathname.startsWith("//")) return HOME;
  // Sign in sends a signed in visit on to `next`: itself would be a loop.
  if (/^\/sign-in\/*$/.test(pathname)) return HOME;

  return `${pathname}${search}${hash}`;
}

/** The address of a step on the way in, which afterwards goes on to `next`. */
export function withNext(path: "/sign-in" | "/consent", next: string): string {
  return `${path}?next=${encodeURIComponent(safeNext(next))}`;
}
