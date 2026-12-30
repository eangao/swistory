# @swistory/shared

## Overview

What both apps and the worker share that is not about making a book: env values, the Supabase Auth clients, email, the database, and storage. Each outside service sits behind one file here, so changing a vendor is a change inside this package.

Later items add the ledger and payments (item 13).

## Key files

| File | Owns |
|---|---|
| `lib/env/schema.ts` | One Zod schema per group of values: client, database, Trigger.dev, email, storage, providers, the words key, the pictures key |
| `lib/env/index.ts` | `clientEnv()`, `dbEnv()`, `emailEnv()`, `storageEnv()` (null when no R2 value is set, an error when only some are), `providerEnv()`, `anthropicApiKey()` and `falKey()` (null when unset), `triggerConfigured()` (whether background runs can be started), and for sign in `supabaseConfigured()`, `supabaseSecretKey()`, `turnstileSiteKey()`, `vercelEnv()`: parsed on first call, kept after. The only place `process.env` is read. |
| `lib/env/parse.ts` | `parseEnv`: one error naming every missing or bad variable, never a value |
| `lib/auth/supabase-server.ts` | `createSupabaseServerClient()` for server components, actions, and route handlers |
| `lib/auth/supabase-browser.ts` | `createSupabaseBrowserClient()` for client components |
| `lib/auth/claims.ts`, `lib/auth/recent.ts` | `getClaims()`: who is signed in, or null; whether they signed in lately enough to delete an account |
| `lib/auth/email-code.ts`, `lib/auth/google.ts` | Sending and checking an email code; starting and finishing Google sign in |
| `lib/auth/refresh-session.ts`, `lib/auth/end-session.ts` | Renewing the sign in for a proxy; signing out |
| `lib/auth/admin.ts` | `getAuthAdmin()`: deletes a sign in record. Null with no `SUPABASE_SECRET_KEY`. |
| `lib/auth/log-failure.ts` | The log line for a sign in failure, with no address, code, or token in it |
| `lib/legal/` | The versions of the terms and the privacy notice, the two blanks (business name, contact address), what an account still has to accept, and `recordConsent` |
| `lib/email/sender.ts` | The `EmailSender` interface and the recording sender |
| `lib/email/resend.ts` | The Resend sender; the only file that imports `resend` |
| `lib/email/index.ts` | `getEmailSender()`: Resend when `RESEND_API_KEY` is set, recording otherwise |
| `lib/db/index.ts` | `getDb()`: Drizzle over postgres.js, connected on first call |
| `lib/db/account-settings.ts` | What `accounts.settings` holds, each field with a default. `church` is the family's church in the grown-up's words, at most `CHURCH_MAX` characters; null means only what all churches share. `jesusDepiction` is how Jesus is shown (`face`, `no-face`, or `not-drawn`); null, or a value not in the list, means `face`. Safe in a browser bundle. |
| `lib/db/values.ts` | Every fixed value (states, kinds, age bands, styles) as Zod enums, used by the tables and the book contract |
| `lib/db/schema/` | The tables for all of Release 1, one file per subject |
| `lib/db/prices.ts`, `lib/db/seed-prices.ts` | The price codes, and their placeholder rows (`npm run db:seed`) |
| `lib/db/testing.ts` | `createTestDb()`: a real Postgres inside a test (PGlite) with the migration applied. `testing-setup.ts` migrates one database per test run and each call loads its own copy. Tests only. |
| `lib/db/migrations/` | drizzle-kit's output. Never hand edit. |
| `lib/storage/index.ts` | `getFileStore()`: R2 when its four values are set, memory otherwise |
| `lib/storage/file-store.ts`, `lib/storage/memory.ts` | The `FileStore` interface and the memory store |
| `lib/storage/r2.ts` | The R2 store; the only file that imports the AWS SDK |

## Commands

```bash
npm run typecheck --workspace @swistory/shared
npx vitest run packages/shared        # from the repo root
```

## Conventions

- A new subpath is added to `exports` in `package.json`; consumers import `@swistory/shared/<subpath>`, never a file path.
- A new env value goes in a schema in `lib/env/schema.ts`, a reader in `lib/env/index.ts` if it is a new group, and `.env.example`. A value a feature can run without is optional, and the code says what happens when it is unset.
- Each `NEXT_PUBLIC_*` value is written out by full name in `clientEnv()`, or Next.js cannot inline it into the browser bundle.
- Files that must never reach the browser start with `import "server-only"`.
- A vendor's package is imported in exactly one file, behind an interface the rest of the code depends on.

## Gotchas

- Nothing here may read env or connect to anything at import. Tests, lint, and the build run with no values set.
- Nothing under `lib/db/` can be deleted (the repo's settings deny it). Seven old files in `lib/db/schema/` (`users.ts`, `stories.ts`, and so on) hold only a comment for that reason; the engineer may remove them.
- Every table has row level security on and no policy, so only the server's own connection reads them.
- Books, pages, characters, and narrations are read and written through `@swistory/story-engine/store`, never with a query of your own: the approval rules live there.
- `accounts.id` points at Supabase's `auth.users`. A test makes one with `addAuthUser`.
- The memory file store forgets everything when the process ends.
- The Supabase clients are for sign in only. Every query goes through Drizzle.
- In a test, `vi.resetModules()` and a fresh `import()` are needed to read env again, because each reader keeps its first result.
