import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { inject } from "vitest";
import type { Db } from "./index";
import * as schema from "./schema";
import type {} from "./testing-setup";

// For tests only: PGlite is a dev dependency. A real Postgres that runs inside the test process,
// with the generated migration applied, so a test needs no database and proves the migration.

export type TestDb = { db: Db; client: PGlite; close: () => Promise<void> };

/** An empty database with every table: its own copy of the one testing-setup.ts migrated. One per test file is enough. */
export async function createTestDb(): Promise<TestDb> {
  const client = new PGlite({ loadDataDir: new Blob([await readFile(inject("testDbCopy"))]) });
  const db = drizzle(client, { schema, casing: "snake_case" });
  await client.waitReady;
  return { db, client, close: () => client.close() };
}

/** A person known to Supabase Auth, with no account row yet. */
export async function addAuthUser(client: PGlite, id: string = randomUUID()): Promise<string> {
  await client.query("insert into auth.users (id) values ($1)", [id]);
  return id;
}
