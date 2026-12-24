import { parseEnv } from "./parse";
import {
  clientEnvSchema,
  dbEnvSchema,
  emailEnvSchema,
  type ClientEnv,
  type DbEnv,
  type EmailEnv,
} from "./schema";

// The only place env values are read (tests/env-access.test.ts). Each group is parsed on first
// use, not at import, so a build and a test run with no values set; the first call that needs a
// missing value throws naming it.

function once<T>(read: () => T): () => T {
  let value: { parsed: T } | undefined;
  return () => (value ??= { parsed: read() }).parsed;
}

// Each NEXT_PUBLIC_* value is written out by name so Next.js inlines it into the browser bundle.
export const clientEnv: () => ClientEnv = once(() =>
  parseEnv(clientEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  }),
);

export const dbEnv: () => DbEnv = once(() =>
  parseEnv(dbEnvSchema, { DATABASE_URL: process.env.DATABASE_URL }),
);

export const emailEnv: () => EmailEnv = once(() =>
  parseEnv(emailEnvSchema, {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
  }),
);

export { parseEnv } from "./parse";
export { clientEnvSchema, dbEnvSchema, emailEnvSchema } from "./schema";
export type { ClientEnv, DbEnv, EmailEnv } from "./schema";
