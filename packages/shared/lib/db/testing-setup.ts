import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    /** The file that holds the migrated, empty test database. */
    testDbCopy: string;
  }
}

/**
 * Runs once before the tests (vitest.config.mts): an empty database gets the generated migration,
 * and a copy of it is saved for `createTestDb`. A fresh database takes seconds to start, and
 * several test files starting one at once ran past the hook's time limit on Windows; loading the
 * copy takes a fraction of a second.
 */
export default async function setup(project: TestProject) {
  const client = new PGlite();
  // Supabase makes this table; the accounts table points at it.
  await client.exec("create schema auth; create table auth.users (id uuid primary key);");
  await migrate(drizzle(client, { casing: "snake_case" }), {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
  const copy = await client.dumpDataDir("none");
  await client.close();

  const folder = await mkdtemp(join(tmpdir(), "swistory-test-db-"));
  const file = join(folder, "migrated.tar");
  await writeFile(file, new Uint8Array(await copy.arrayBuffer()));
  project.provide("testDbCopy", file);

  return () => rm(folder, { recursive: true, force: true });
}
