import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * The one way to read or write Postgres. Roadmap item 2 rewrites this folder with the new schema.
 *
 * - Connects to Supabase through the pooler in transaction mode (port 6543), which does not
 *   support prepared statements, so `prepare: false`.
 * - `casing: 'snake_case'` here and in drizzle.config.ts.
 * - The connection is made on first use, so importing this file needs no database: a build
 *   and a test run with no DATABASE_URL.
 */
function connect(url: string) {
  const client = postgres(url, { prepare: false, max: 10 });
  return drizzle(client, { schema, casing: 'snake_case' });
}

export type Db = ReturnType<typeof connect>;

let dbSingleton: Db | undefined;

export function getDb(): Db {
  if (!dbSingleton) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL is not set');
    }
    dbSingleton = connect(url);
  }
  return dbSingleton;
}

export { schema };
