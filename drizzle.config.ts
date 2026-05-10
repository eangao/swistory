import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for drizzle-kit. Copy .env.example to .env.local and fill in.');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './packages/shared/lib/db/schema/index.ts',
  out: './packages/shared/lib/db/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  verbose: true,
  strict: true,
  casing: 'snake_case',
});
