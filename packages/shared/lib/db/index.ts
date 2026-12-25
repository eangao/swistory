import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { dbEnv } from "../env";
import * as schema from "./schema";

/**
 * The one way to read or write Postgres.
 *
 * - Connects to Supabase through the pooler in transaction mode (port 6543), which does not
 *   support prepared statements, so `prepare: false`.
 * - `casing: 'snake_case'` here and in drizzle.config.ts.
 * - The connection is made on first use, so importing this file needs no database: a build
 *   and a test run with no DATABASE_URL.
 */
function connect(url: string) {
  const client = postgres(url, { prepare: false, max: 10 });
  return drizzle(client, { schema, casing: "snake_case" });
}

type Connected = ReturnType<typeof connect>;

/**
 * What a function that queries takes: the app's database, a transaction, or a test's
 * (@swistory/shared/db/testing).
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let dbSingleton: Connected | undefined;

export function getDb(): Connected {
  if (!dbSingleton) {
    dbSingleton = connect(dbEnv().DATABASE_URL);
  }
  return dbSingleton;
}

export { schema };
