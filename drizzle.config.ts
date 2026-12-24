import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// The same file the app reads: apps/creator/.env.local. With no file, nothing is loaded.
loadEnvConfig("./apps/creator");

// DATABASE_MIGRATE_URL is read directly and may be empty, so `drizzle-kit generate` and
// `drizzle-kit check` run with no database (ci has no database secret). `drizzle-kit migrate`
// is the engineer's: it needs the session mode pooler (port 5432) in DATABASE_MIGRATE_URL.
export default defineConfig({
  dialect: "postgresql",
  // The index, not the folder, so test files beside the schema are never loaded.
  schema: "./packages/shared/lib/db/schema/index.ts",
  out: "./packages/shared/lib/db/migrations",
  schemaFilter: ["public"],
  dbCredentials: { url: process.env.DATABASE_MIGRATE_URL ?? "" },
  verbose: true,
  strict: true,
  casing: "snake_case",
});
