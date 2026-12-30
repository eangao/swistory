import { z } from "zod";

// Empty strings from .env files count as unset, so optional values stay optional.
const emptyAsUndefined = (value: unknown) => (value === "" ? undefined : value);

const required = z.preprocess(emptyAsUndefined, z.string().min(1));
const requiredUrl = z.preprocess(emptyAsUndefined, z.url());
const optional = z.preprocess(emptyAsUndefined, z.string().min(1).optional());

// What the browser may see. Both apps use the same Supabase Auth project.
export const clientEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: requiredUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required,
  NEXT_PUBLIC_SITE_URL: requiredUrl,
});

// Optional, server only. Unset, deleting an account is switched off (lib/auth/admin).
export const authAdminEnvSchema = z.object({
  SUPABASE_SECRET_KEY: optional,
});

// Optional: unset, sign in has no captcha.
export const captchaEnvSchema = z.object({
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optional,
});

// Set by Vercel itself, so not listed in .env.example.
export const vercelEnvSchema = z.object({
  VERCEL_ENV: optional,
  VERCEL_BRANCH_URL: optional,
});

// The Supabase pooler in transaction mode (port 6543): the app and the Trigger.dev tasks.
export const dbEnvSchema = z.object({
  DATABASE_URL: requiredUrl,
});

// Optional: unset, no book can be made. The Trigger.dev SDK reads the key itself.
export const triggerEnvSchema = z.object({
  TRIGGER_SECRET_KEY: optional,
});

// Both optional: with no key, email is recorded and not sent (lib/email).
export const emailEnvSchema = z.object({
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
});

// Cloudflare R2. Optional as a group: with none set, files go to the memory store (lib/storage).
export const storageEnvSchema = z.object({
  R2_ACCOUNT_ID: required,
  R2_ACCESS_KEY_ID: required,
  R2_SECRET_ACCESS_KEY: required,
  R2_BUCKET_NAME: required,
});

// PROVIDER_<CAPABILITY>=<provider>:<model>. Unset means the mock adapter. The registry in
// @swistory/story-engine/providers reads the values; here they are only passed on.
export const providerEnvSchema = z.object({
  PROVIDER_STORY_PLAN: optional,
  PROVIDER_STORY: optional,
  PROVIDER_REWRITE: optional,
  PROVIDER_FAITHFULNESS: optional,
  PROVIDER_PICTURE: optional,
  PROVIDER_PICTURE_CHECK: optional,
  PROVIDER_VOICE: optional,
  PROVIDER_SCREEN: optional,
});

// Optional: unset, a book's words can come only from the mock. The first real call says so.
export const anthropicEnvSchema = z.object({
  ANTHROPIC_API_KEY: optional,
});

// Optional: unset, a book's pictures can come only from the mock. The first real call says so.
export const falEnvSchema = z.object({
  FAL_KEY: optional,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type VercelEnv = z.infer<typeof vercelEnvSchema>;
export type DbEnv = z.infer<typeof dbEnvSchema>;
export type EmailEnv = z.infer<typeof emailEnvSchema>;
export type StorageEnv = z.infer<typeof storageEnvSchema>;
export type ProviderEnv = z.infer<typeof providerEnvSchema>;
