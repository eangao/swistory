import { parseEnv } from "./parse";
import {
  anthropicEnvSchema,
  authAdminEnvSchema,
  captchaEnvSchema,
  clientEnvSchema,
  dbEnvSchema,
  emailEnvSchema,
  falEnvSchema,
  providerEnvSchema,
  storageEnvSchema,
  triggerEnvSchema,
  vercelEnvSchema,
  type ClientEnv,
  type DbEnv,
  type EmailEnv,
  type ProviderEnv,
  type StorageEnv,
  type VercelEnv,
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

/** Whether sign in can work at all. It never throws, so a page can ask before it needs a value. */
export const supabaseConfigured: () => boolean = once(() =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
);

export const supabaseSecretKey: () => string | null = once(
  () =>
    parseEnv(authAdminEnvSchema, { SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY })
      .SUPABASE_SECRET_KEY ?? null,
);

export const turnstileSiteKey: () => string | null = once(
  () =>
    parseEnv(captchaEnvSchema, {
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    }).NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null,
);

export const vercelEnv: () => VercelEnv = once(() =>
  parseEnv(vercelEnvSchema, {
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL,
  }),
);

export const dbEnv: () => DbEnv = once(() =>
  parseEnv(dbEnvSchema, { DATABASE_URL: process.env.DATABASE_URL }),
);

/** Whether background runs can be started. The key itself is the Trigger.dev SDK's to read. */
export const triggerConfigured: () => boolean = once(
  () =>
    parseEnv(triggerEnvSchema, { TRIGGER_SECRET_KEY: process.env.TRIGGER_SECRET_KEY }).TRIGGER_SECRET_KEY !==
    undefined,
);

export const emailEnv: () => EmailEnv = once(() =>
  parseEnv(emailEnvSchema, {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
  }),
);

/** Null when none of the group is set. Some but not all is an error naming the rest. */
export const storageEnv: () => StorageEnv | null = once(() => {
  const source = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  };
  return Object.values(source).some(Boolean) ? parseEnv(storageEnvSchema, source) : null;
});

export const providerEnv: () => ProviderEnv = once(() =>
  parseEnv(providerEnvSchema, {
    PROVIDER_STORY_PLAN: process.env.PROVIDER_STORY_PLAN,
    PROVIDER_STORY: process.env.PROVIDER_STORY,
    PROVIDER_REWRITE: process.env.PROVIDER_REWRITE,
    PROVIDER_FAITHFULNESS: process.env.PROVIDER_FAITHFULNESS,
    PROVIDER_PICTURE: process.env.PROVIDER_PICTURE,
    PROVIDER_PICTURE_CHECK: process.env.PROVIDER_PICTURE_CHECK,
    PROVIDER_VOICE: process.env.PROVIDER_VOICE,
    PROVIDER_SCREEN: process.env.PROVIDER_SCREEN,
  }),
);

export const anthropicApiKey: () => string | null = once(
  () =>
    parseEnv(anthropicEnvSchema, { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY }).ANTHROPIC_API_KEY ??
    null,
);

export const falKey: () => string | null = once(
  () => parseEnv(falEnvSchema, { FAL_KEY: process.env.FAL_KEY }).FAL_KEY ?? null,
);

export { parseEnv } from "./parse";
export {
  anthropicEnvSchema,
  authAdminEnvSchema,
  captchaEnvSchema,
  clientEnvSchema,
  dbEnvSchema,
  emailEnvSchema,
  falEnvSchema,
  providerEnvSchema,
  storageEnvSchema,
  triggerEnvSchema,
  vercelEnvSchema,
} from "./schema";
export type { ClientEnv, DbEnv, EmailEnv, ProviderEnv, StorageEnv, VercelEnv } from "./schema";
