import "server-only";
import { logAuthFailure } from "./log-failure";
import { createSupabaseServerClient } from "./supabase-server";

/** Google's address to send the browser to. The proof for the return trip is left in a cookie. */
export async function startGoogleSignIn({ redirectTo }: { redirectTo: string }): Promise<{ url: string } | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });

    if (!error && data.url) return { url: data.url };
    logAuthFailure("Starting Google sign in", error ?? { message: "no address came back" });
  } catch (error) {
    logAuthFailure("Starting Google sign in", error);
  }

  return null;
}

/** Swaps the code from the callback for a session. */
export async function finishGoogleSignIn(code: string): Promise<boolean> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) return true;
    logAuthFailure("Finishing Google sign in", error);
  } catch (error) {
    logAuthFailure("Finishing Google sign in", error);
  }

  return false;
}
