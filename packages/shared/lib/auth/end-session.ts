import "server-only";
import { cookies } from "next/headers";
import { logAuthFailure } from "./log-failure";
import { createSupabaseServerClient } from "./supabase-server";

/** Signs this device out. For an action or a route handler: a page cannot clear cookies. */
export async function endSession(): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) logAuthFailure("Signing out", error);
  } catch (error) {
    logAuthFailure("Signing out", error);
  }

  // Whatever the call did: the session may belong to an account that is already deleted.
  const cookieStore = await cookies();
  for (const { name } of cookieStore.getAll()) {
    if (name.startsWith("sb-")) cookieStore.delete(name);
  }
}
