import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as schema from './schema';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set');
}

/**
 * Drizzle client.
 *
 * Notes:
 * - Connects to Supabase via the PgBouncer pooler in TRANSACTION mode (port 6543).
 * - `prepare: false` is required because transaction-mode pooler does not support
 *   prepared statements. (Risk #6 mitigation, Decision 2026-05-10.04 plan.)
 * - This is the ONLY way to read or write Postgres data. Do NOT use `supabase.from(...)`
 *   for queries — that client is reserved for Realtime subscriptions only.
 */
const client = postgres(process.env.DATABASE_URL, {
  prepare: false,
  max: 10,
});

export const db = drizzle(client, { schema, casing: 'snake_case' });

/**
 * Supabase client — Realtime subscriptions ONLY.
 *
 * Used in the editor and dashboard to react to `stories.status` flipping
 * (`draft → illustrating → ready`). Anything that reads or writes data
 * goes through `db` (Drizzle) above.
 */
let supabaseSingleton: SupabaseClient | null = null;
export function supabaseRealtime(): SupabaseClient {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required for Realtime');
  }
  if (!supabaseSingleton) {
    supabaseSingleton = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      { auth: { persistSession: false } },
    );
  }
  return supabaseSingleton;
}

export { schema };
