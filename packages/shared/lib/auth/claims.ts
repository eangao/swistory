import "server-only";
import { cache } from "react";
import { supabaseConfigured } from "../env";
import { createSupabaseServerClient } from "./supabase-server";

/** `sub` is the account id; `amr` says how and when the person signed in. */
export type SessionClaims = { sub: string; email: string | null; amr: unknown };

/** The verified claims of this request's session, or null. Runs once per request. */
export const getClaims = cache(async (): Promise<SessionClaims | null> => {
  if (!supabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;

  const { sub, email, amr } = data.claims;
  return { sub, email: email ?? null, amr };
});
