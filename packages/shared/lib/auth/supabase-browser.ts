import { createBrowserClient } from "@supabase/ssr";
import { clientEnv } from "../env";

/** The Supabase Auth client for client components. */
export function createSupabaseBrowserClient() {
  const env = clientEnv();

  return createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
