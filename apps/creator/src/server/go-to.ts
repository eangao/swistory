import type { Route } from "next";
import { redirect } from "next/navigation";

/**
 * Redirects to a path of this app. The one place a built path is cast for typed routes.
 * It works by throwing, so never call it inside a `try` that would catch it.
 */
export function goTo(path: string): never {
  redirect(path as Route);
}
