import "server-only";
import { createClient } from "@supabase/supabase-js";
import { clientEnv, supabaseSecretKey } from "../env";

/** Null with no secret key. The one place that key is used. */
export function getAuthAdmin(): { deleteAccount(id: string): Promise<void> } | null {
  const secretKey = supabaseSecretKey();
  if (!secretKey) return null;

  const supabase = createClient(clientEnv().NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  return {
    async deleteAccount(id) {
      const { error } = await supabase.auth.admin.deleteUser(id);

      // Not found means an earlier try already removed it.
      if (error && error.code !== "user_not_found") {
        // Only the code: the message can quote the address, and this error gets logged.
        throw new Error(`Deleting the sign in record failed: ${error.code ?? "unknown"}`);
      }
    },
  };
}
