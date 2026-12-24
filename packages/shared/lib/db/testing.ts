import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./index";
import * as schema from "./schema";

// For tests only: PGlite is a dev dependency. A real Postgres that runs inside the test process,
// with the generated migration applied, so a test needs no database and proves the migration.

export type TestDb = { db: Db; client: PGlite; close: () => Promise<void> };

/** An empty database with every table. One per test file is enough; it takes about a second. */
export async function createTestDb(): Promise<TestDb> {
  const client = new PGlite();
  // Supabase makes this table; the accounts table points at it.
  await client.exec("create schema auth; create table auth.users (id uuid primary key);");
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)) });
  return { db, client, close: () => client.close() };
}

/** A person known to Supabase Auth, with no account row yet. */
export async function addAuthUser(client: PGlite, id: string = randomUUID()): Promise<string> {
  await client.query("insert into auth.users (id) values ($1)", [id]);
  return id;
}
