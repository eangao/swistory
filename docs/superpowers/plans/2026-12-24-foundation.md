# Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the repo onto the new stack so that a clean install, lint, typecheck, test, `db:check`, and build are all real and green with no environment values, and the creator app shows a placeholder page in the mock's look.

**Architecture:** Keep the workspaces. Old vendors and Phase 1 stubs are deleted; the pieces later items stand on (env reader, Supabase clients, email sender, Trigger.dev config, tokens, a first shadcn component, the GSAP wrapper) land in the workspace the direction design names, each with a test beside it. Repo-wide rules are held by guard tests in `tests/`.

**Tech Stack:** Next.js 16.2, React 19, TypeScript 6 strict, Tailwind v4, shadcn `base-nova` on `@base-ui/react`, `@supabase/ssr`, Trigger.dev v4, Resend, GSAP, Drizzle, Vitest 4, ESLint 9, Turborepo, npm workspaces, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-24-foundation-design.md`

## Global Constraints

- Run everything on Node 24: `export PATH=/opt/node24/bin:$PATH` in a cloud session.
- Nothing under `packages/shared/lib/db/` is deleted. `drizzle-kit generate` is never run with the real config's `out` folder.
- No environment value is needed by `npm run lint`, `typecheck`, `test`, `db:check`, or `build`.
- No hex colour outside `packages/ui/styles/theme.css`. No SwiVerse colour (`#0a0a12`, `#7c5cfc`, `#ec4899`) anywhere.
- `process.env` is read only in `packages/shared/lib/env/` and in root or app config files.
- Copy never says "user", "generate", "viewer", "AI art book"; no emojis; no vendor or model name.
- Added packages take the versions in section 6 of the spec. TypeScript stays on 6; if a part does not work with it, the part's version moves.
- Commit as `Elmar A. Angao <elmarcera@gmail.com>`, scope `foundation`.
- No lint, typecheck, or test setting is loosened to get green.

## Review Focus

1. **A build with no env values.** Expected: `npm run build` succeeds. Pinned by Task 9's build step, run with every Supabase, database, and Resend value unset.
2. **An empty string in `.env.local`** (the example file ships empty values). Expected: treated as unset, and a required one is named in the error. Pinned in Task 4's tests.
3. **Several values missing at once.** Expected: one error naming all of them once. Pinned in Task 4.
4. **A server component reading the session** (cookies cannot be set there). Expected: the Supabase server client swallows the failed write. Pinned in Task 5.
5. **No Resend key.** Expected: `send` resolves, nothing leaves the machine, and the email can be inspected. Pinned in Task 6.

---

### Task 1: The test runner, the vendor guard, and the clear-out

**Files:**
- Create: `vitest.config.mts`, `vitest.setup.ts`, `tests/server-only-stub.ts`, `tests/repo-files.ts`, `tests/vendors.test.ts`
- Modify: root `package.json`, `turbo.json`, `tsconfig.json`, `.gitignore`, every workspace `package.json`, `packages/shared/lib/db/index.ts`, `apps/creator/next.config.ts`, `apps/creator/tsconfig.json`
- Move: `apps/creator/app/{layout.tsx,page.tsx,globals.css}` to `apps/creator/src/app/`
- Delete: everything section 5.1 of the spec lists, plus `packages/config/tailwind/`

**Interfaces:**
- Produces: `tests/repo-files.ts` exporting `repoRoot: string`, `listFiles(globs: string[]): string[]` (repo-relative paths, never `node_modules`, `.next`, `.turbo`, `.claude`, `docs`), and `readRepoFile(path: string): string`. `npm run test` is `vitest run`. Vitest projects: `creator` (root `apps/creator`, alias `@` to `src`), `shared`, `ui`, `story-engine`, `repo` (`tests/`). All have globals on, `node` environment, the `server-only` alias.

- [ ] **Step 1: Install the runner.** Add to the root `devDependencies`: `vitest`, `@vitest/coverage-v8`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `tsx`. Write `vitest.config.mts` with the five projects and `vitest.setup.ts` importing `@testing-library/jest-dom/vitest`. Root scripts: `"test": "vitest run"`, `"test:coverage": "vitest run --coverage"`. Remove the `test` and `test:e2e` tasks from `turbo.json`.

- [ ] **Step 2: Write the failing guard**, `tests/vendors.test.ts`:

```ts
const BANNED = [/^@clerk\//, /^@upstash\//, /^@google-cloud\//, /^@radix-ui\//, /^@sentry\//, /^posthog/, /^@dnd-kit\//];

it("no manifest names an old vendor", () => {
  for (const file of listFiles(["package.json", "apps/*/package.json", "packages/**/package.json"])) {
    const manifest = JSON.parse(readRepoFile(file));
    const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies });
    expect(names.filter((name) => BANNED.some((re) => re.test(name))), file).toEqual([]);
  }
});

it("no source file imports an old vendor", () => {
  // every .ts and .tsx under apps/ and packages/: no `from "@clerk/`, `@upstash/`, `@google-cloud/`, `@radix-ui/`
});

it("the placeholder workspaces have no manifest", () => {
  // apps/reader, apps/kids, packages/ads, packages/content-review, packages/ui-kids
});
```

- [ ] **Step 3: Run it.** `npx vitest run tests/vendors.test.ts`. Expected: the first two fail naming `@clerk/nextjs` and the rest.

- [ ] **Step 4: Clear out.** Delete the files in spec 5.1. Rewrite the manifests: remove the packages in 5.1; set `engines.node` to `24.x`, `@types/node` to `^24`; `drizzle-kit` `^0.31.11`, `drizzle-orm` `^0.45.4`; move `@anthropic-ai/sdk` `^1.15.0` to `packages/story-engine`; drop every `exports` entry whose file is gone. `packages/story-engine` keeps a manifest and an `src/index.ts` that exports nothing yet. Move the creator's `app/` to `src/app/` and add the `@/*` path to its `tsconfig.json`. In `packages/shared/lib/db/index.ts`: remove `supabaseRealtime`; export `getDb()` that creates the postgres client and Drizzle instance on first call (still `prepare: false`, `casing: 'snake_case'`). Strip the old image hosts from `next.config.ts`. Reduce `src/app/layout.tsx` and `page.tsx` to a bare heading for now (Task 9 writes the real page).

- [ ] **Step 5: Install and check.** `rm -rf node_modules package-lock.json && npm install`, then `npm run typecheck` and `npx vitest run tests/vendors.test.ts`. Expected: both green.

- [ ] **Step 6: Commit** `chore(foundation): remove the old vendors and Phase 1 stubs, add Vitest`.

### Task 2: Real ESLint, the database commands, and `ci`

**Files:**
- Create: `eslint.config.mjs`
- Modify: `packages/config/eslint/{index.js,package.json}`, delete `packages/config/eslint/nextjs.js`; every workspace `package.json` (`"lint": "eslint ."`); `drizzle.config.ts`; root `package.json`; `.github/workflows/ci.yml`; `turbo.json` (`globalEnv` reduced to the names in spec 5.4 plus `TRIGGER_PROJECT_REF`, `DATABASE_MIGRATE_URL`)
- Test: `tests/tooling.test.ts`

**Interfaces:**
- Produces: `@swistory/config-eslint` default export, a flat config array (`eslint-config-next` core web vitals and typescript, `settings.next.rootDir` `apps/creator/`, ignores for `.next`, `next-env.d.ts`, `.claude`, `docs`, `coverage`, `.trigger`). Root scripts `lint` (`turbo run lint` plus `eslint` on the root files), `db:check`.

- [ ] **Step 1: Write the failing test**, `tests/tooling.test.ts`:

```ts
it("every workspace lints for real", () => {
  // each apps/*/package.json and packages/**/package.json with a lint script: script === "eslint ."
});
it("ci runs lint, typecheck, test, db:check, and build on the pinned Node", () => {
  const ci = readRepoFile(".github/workflows/ci.yml");
  for (const step of ["npm ci", "npm run lint", "npm run typecheck", "npm run test", "npm run db:check", "npm run build"]) expect(ci).toContain(`run: ${step}`);
  expect(ci).toContain("node-version-file: .nvmrc");
});
it("drizzle-kit needs no database to load its config", () => {
  expect(readRepoFile("drizzle.config.ts")).not.toMatch(/throw new Error/);
});
```

- [ ] **Step 2: Run it.** Expected: all three fail.
- [ ] **Step 3: Write the ESLint config and scripts**, following SwiVerse's `eslint.config.mjs`. Rewrite `drizzle.config.ts` as SwiVerse's (`dbCredentials: { url: process.env.DATABASE_MIGRATE_URL ?? "" }`, `schemaFilter: ["public"]`, keep `casing: 'snake_case'` and this repo's schema and out paths). Add the two steps to `ci.yml`.
- [ ] **Step 4: Run** `npm run lint`, `npm run db:check`, and the test. Expected: green; fix any lint finding in the code, not in the config. Prove `db:generate` loads with no database by running `npx drizzle-kit generate --config <scratch copy of the config with out pointed at the scratchpad>`; expected: it writes SQL there and exits 0.
- [ ] **Step 5: Commit** `chore(foundation): real ESLint, db:check, and build in ci`.

### Task 3: The tokens

**Files:**
- Create: `packages/ui/styles/theme.css`, `packages/ui/styles/theme.test.ts`, `packages/ui/styles/read-theme.ts`, `tests/colours.test.ts`
- Modify: `apps/creator/src/app/globals.css`, `packages/ui/package.json` (exports `./styles/*`)

**Interfaces:**
- Produces: `readTokens(): Record<string, string>` from `read-theme.ts` (parses the `:root` block of `theme.css`; keys keep the `--`), and `contrast(a: string, b: string): number` (WCAG ratio of two hex colours). Tailwind utilities `bg-swi-*`, `text-swi-*`, `border-swi-*` for every colour token; `rounded-swi-card|field|tile|chip|pill`; `font-display`, `font-sans`; `min-h-swi-touch`.

- [ ] **Step 1: Write the failing tests.** `theme.test.ts` asserts each row of the spec's 5.3 table exactly (`expect(tokens["--swi-primary"]).toBe("#1F3B8A")` and so on for all eighteen colour values, the five radii, the two touch sizes), then the pairs at 4.5:1 or better: ink on ground, ink on surface, ink-muted on ground, ink-muted on surface, primary-fg on primary, primary on surface, primary on ground, ink on accent, accent-ink on accent-soft, success on success-tint, warning-ink on surface, warning-ink on accent-tint, danger on surface, primary-fg on danger. `tests/colours.test.ts`: no `#rgb`/`#rrggbb` literal in any `.ts`, `.tsx`, `.css` under `apps/` and `packages/` except `packages/ui/styles/theme.css` and `*.test.ts`; none of the three SwiVerse colours in any tracked text file outside `docs/` and `AGENTS.md` files.
- [ ] **Step 2: Run them.** Expected: fail, no `theme.css`.
- [ ] **Step 3: Write `theme.css`:** the `:root` tokens, the shadcn role variables mapped onto them, and the `@theme inline` bridge. `globals.css` becomes `@import "tailwindcss"; @import "tw-animate-css"; @import "@swistory/ui/styles/theme.css"; @source "../../../../packages/ui";` plus the body base.
- [ ] **Step 4: Run the tests.** Expected: pass. If a pair fails, the pair is wrong for that use, not the mock's value: drop the pair and note it in the spec, except danger, whose value is ours to pick.
- [ ] **Step 5: Commit** `feat(foundation): the mock's colours, fonts, and radii as the swi tokens`.

### Task 4: The env reader

**Files:**
- Create: `packages/shared/lib/env/{schema.ts,parse.ts,index.ts,env.test.ts}`, `tests/env-access.test.ts`
- Modify: `packages/shared/package.json` (exports `./env`), `.env.example`

**Interfaces:**
- Produces: `parseEnv<T extends z.ZodType>(schema: T, source: Record<string, string | undefined>): z.infer<T>`; `clientEnvSchema`, `dbEnvSchema`, `emailEnvSchema`; `clientEnv(): ClientEnv`, `dbEnv(): DbEnv`, `emailEnv(): EmailEnv`, each parsed on first call and cached. `emailEnv().RESEND_API_KEY` is optional; `EMAIL_FROM` is optional.

- [ ] **Step 1: Write the failing tests:** a full set parses; `""` counts as unset; a missing `NEXT_PUBLIC_SUPABASE_URL` throws `Missing or invalid environment variables: NEXT_PUBLIC_SUPABASE_URL. See .env.example.`; two missing values are both named, once each; a site url that is not a url is named; importing the module with nothing set does not throw; `clientEnv()` reads again after `vi.resetModules()`. `tests/env-access.test.ts`: `process.env` appears in no `.ts`/`.tsx` under `apps/` and `packages/` outside `packages/shared/lib/env/`, `*.config.ts`, and tests.
- [ ] **Step 2: Run.** Expected: fail, module not found.
- [ ] **Step 3: Implement.** `clientEnv()` must reference each `NEXT_PUBLIC_*` by full name so Next inlines it. Point `packages/shared/lib/db/index.ts` at `dbEnv()`.
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `feat(foundation): env values read in one place, on first use`.

### Task 5: The Supabase Auth clients

**Files:**
- Create: `packages/shared/lib/auth/{supabase-server.ts,supabase-browser.ts,supabase.test.ts}`
- Modify: `packages/shared/package.json` (deps `@supabase/ssr`, `@supabase/supabase-js`, `server-only`; peer `next`; exports `./auth/supabase-server`, `./auth/supabase-browser`)

**Interfaces:**
- Consumes: `clientEnv()`.
- Produces: `createSupabaseServerClient(): Promise<SupabaseClient>`, `createSupabaseBrowserClient(): SupabaseClient`.

- [ ] **Step 1: Write the failing tests** with `@supabase/ssr` and `next/headers` mocked: the server client is made with the url and publishable key from env; its `getAll` returns the cookie store's cookies; its `setAll` writes each cookie with its options; when the store's `set` throws, `setAll` does not; the browser client is made with the same two values.
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Implement,** from SwiVerse's `src/server/auth/supabase.ts` and `src/lib/supabase/browser.ts`.
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `feat(foundation): Supabase Auth clients for the server and the browser`.

### Task 6: The email sender

**Files:**
- Create: `packages/shared/lib/email/{sender.ts,resend.ts,index.ts,email.test.ts}`
- Modify: `packages/shared/package.json` (deps `resend`, `react-email`; exports `./email`)

**Interfaces:**
- Consumes: `emailEnv()`.
- Produces: `interface Email { to: string; subject: string; react: ReactElement }`, `interface EmailSender { send(email: Email): Promise<{ id: string }> }`, `createRecordingSender(): EmailSender & { sent: Email[] }`, `createResendSender(apiKey: string, from: string): EmailSender`, `getEmailSender(): EmailSender` (Resend when `RESEND_API_KEY` is set, the recording sender otherwise). The default `from` is `swiStories <noreply@swistories.com>` when `EMAIL_FROM` is unset.

- [ ] **Step 1: Write the failing tests** with `resend` mocked: no key gives the recording sender, `send` resolves with an id and `sent` holds the email; with a key, Resend's `emails.send` gets `from`, `to`, `subject`, `react`; a Resend error result rejects with its message.
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `feat(foundation): the email sender, recording when there is no key`.

### Task 7: Trigger.dev

**Files:**
- Create: `apps/creator/trigger.config.ts`, `apps/creator/src/trigger/{ping.ts,ping.test.ts}`
- Modify: `apps/creator/package.json` (deps `@trigger.dev/sdk` 4.7.6; dev `@trigger.dev/build` 4.7.6, `trigger.dev` 4.7.6; script `trigger:dev`), root `package.json` (`trigger:dev` passing through), `.gitignore` (`.trigger/`)

**Interfaces:**
- Produces: `pingTask` (id `ping`, `maxDuration` 30, one attempt) and `ping(now?: Date): { ok: true; at: string }`.

- [ ] **Step 1: Write the failing tests:** `ping(new Date("2026-12-24T00:00:00Z"))` is `{ ok: true, at: "2026-12-24T00:00:00.000Z" }`; `pingTask.id` is `"ping"`; the config's `dirs` is `["./src/trigger"]`, its project is `TRIGGER_PROJECT_REF` when set and `proj_placeholder` when not, and `retries.default.maxAttempts` is 3.
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Implement,** from SwiVerse's `trigger.config.ts` (ffmpeg extension kept, `additionalFiles` and `processKeepAlive` left for item 6).
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `feat(foundation): the Trigger.dev config and a ping task`.

### Task 8: The first component and the GSAP wrapper

**Files:**
- Create: `packages/ui/components.json`, `apps/creator/components.json`, `packages/ui/lib/{utils.ts,gsap.ts,gsap.test.ts}`, `packages/ui/components/{button.tsx,button.test.tsx}`, `tests/gsap-access.test.ts`
- Modify: `packages/ui/package.json` (deps `@base-ui/react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `gsap`, `lucide-react`, `tw-animate-css`; dev `shadcn`; exports `./components/*`, `./lib/*`, `./styles/*`), `packages/ui/tsconfig.json`

**Interfaces:**
- Produces: `cn(...inputs)`; `Button` with `variant` `"default" | "outline" | "ghost" | "accent"` and `size` `"default" | "sm" | "lg"`, and `buttonVariants`; `gsap` and `shouldSkipAnimations(): boolean`.

- [ ] **Step 1: Write the failing tests** (jsdom): `Button` renders a `button` with its label and `data-slot="button"`; `variant="outline"` carries `border-swi-primary`; the default carries `bg-swi-primary` and `rounded-swi-pill` and `min-h-swi-touch`; a click calls `onClick`; `disabled` does not. `shouldSkipAnimations()` is true when `matchMedia("(prefers-reduced-motion: reduce)")` matches and true when there is no `window`. `tests/gsap-access.test.ts`: `from "gsap` appears only in `packages/ui/lib/gsap.ts`.
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Implement,** from SwiVerse's `src/components/ui/button.tsx`, `src/lib/utils.ts`, `src/lib/gsap.ts`.
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `feat(foundation): shadcn base-nova set up with a Button, and the GSAP wrapper`.

### Task 9: The placeholder page

**Files:**
- Modify: `apps/creator/src/app/{layout.tsx,page.tsx}`
- Create: `apps/creator/src/app/page.test.tsx`, `tests/copy.test.ts`

**Interfaces:**
- Consumes: the tokens' utilities, `cn`.

- [ ] **Step 1: Write the failing tests** (jsdom): the page has the level one heading "Story books for your child, made from your idea"; it shows "swiStories"; it lists four steps whose titles are "Tell us your idea", "We write the story plan", "Check every page", "Read, download or watch"; it has no link. `tests/copy.test.ts`: no `.tsx` under `apps/*/src/app` or `packages/ui/components` contains, in a string or JSX text, the whole words `user`, `users`, `generate`, `generated`, `viewer`, or "AI art book" (case ignored; test files skipped).
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Write the page and the layout** (Baloo 2 and Nunito through `next/font/google` as the `--font-baloo` and `--font-nunito` variables the theme reads; metadata title "swiStories", description from the lead line; `metadataBase` from a constant, not env).
- [ ] **Step 4: Run** the tests, then `npm run build` with no env values set. Expected: green, `/` prerendered static.
- [ ] **Step 5: Look at it.** `npm run start` in `apps/creator`, screenshot at 1280 and 390 wide with Playwright, compare with `mock/01-landing.html`.
- [ ] **Step 6: Commit** `feat(foundation): the placeholder page in the new look`.

### Task 10: The docs

**Files:**
- Rewrite: `AGENTS.md`, `apps/creator/AGENTS.md`, `packages/shared/AGENTS.md`, `packages/story-engine/AGENTS.md`, `packages/ui/AGENTS.md`, `packages/config/AGENTS.md`, `README.md`, `packages/ui/README.md`
- Move: `DEFERRED.md` to `docs/archive/DEFERRED-phase-1.md`; create `docs/archive/README.md`
- Modify: `apps/reader/README.md`, `apps/kids/README.md`, `packages/ads/README.md`, `packages/content-review/README.md`, `packages/ui-kids/README.md`, `CHANGELOG.md` (one line), `docs/superpowers/roadmap.md` (item 1's row only), `.github/pull_request_template.md` (name the five checks)
- Test: `tests/docs.test.ts`

- [ ] **Step 1: Write the failing test:** every `AGENTS.md` has a sibling `CLAUDE.md`; no `AGENTS.md` or `README.md` mentions Clerk, Upstash, QStash, Imagen, Vertex, `DEFERRED.md` at the root, or "Phase 1"; every path the root `AGENTS.md` puts in backticks that starts with `apps/`, `packages/`, `docs/`, or `tests/` exists.
- [ ] **Step 2: Run.** Expected: fail.
- [ ] **Step 3: Write the docs.**
- [ ] **Step 4: Run.** Expected: pass.
- [ ] **Step 5: Commit** `docs(foundation): AGENTS.md and the context files for the new direction`.

### Task 11: Verify, review, open the PR

- [ ] **Step 1:** `git fetch origin dev && git merge origin/dev`.
- [ ] **Step 2:** From a clean tree: `rm -rf node_modules && npm ci`, then `npm run lint`, `npm run typecheck`, `npm run test`, `npm run db:check`, `npm run build`, with no env values. Record each result.
- [ ] **Step 3:** Whole-branch code review by a fresh reviewer; fix what it finds.
- [ ] **Step 4:** Push `feat/foundation`, open the PR into `dev` with the calls from section 8 of the spec, what was run, and what was not seen. Do not merge.
