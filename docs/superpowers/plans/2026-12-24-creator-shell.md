# Creator Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A grown-up signs in by email code or Google, agrees to the terms, and lands in a working creator frame: the header, My books, Settings (with delete account), the landing page, and the reading pages.

**Architecture:** Everything that touches Supabase Auth sits behind plain functions in `packages/shared/lib/auth`; consent sits in `packages/shared/lib/legal`. In the creator app a proxy refreshes the session and redirects signed out visits, and one gate (`requireAccount`) that every guarded page and action calls itself is the authority. Pages are server components; only forms, the menu, and the captcha are client components.

**Tech Stack:** Next.js 16.2 App Router, React 19, `@supabase/ssr` 0.12, Drizzle ORM 0.45, Zod 4, Tailwind v4 with `--swi-*` tokens, `@base-ui/react`, Vitest 4 with PGlite and Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-24-creator-shell-design.md` ("the design"; section numbers below are its sections). Exact copy, messages, and tables are in the design; use its words verbatim.

## Global Constraints

- Node 24: `export PATH=/opt/node24/bin:$PATH`. Lint, typecheck, test, and build need no environment value. No env value is read at import; `process.env` is read only in `packages/shared/lib/env`.
- `@supabase/ssr` and `@supabase/supabase-js` are imported only in `packages/shared/lib/auth`. Server files there start with `import "server-only"`.
- Every query goes through Drizzle's builder: no raw SQL, no queries through the Supabase client. No schema change and no migration. Nothing under `packages/shared/lib/db/` is deleted.
- Stay inside what item 3 owns (the design, section 4). Never touch `apps/creator/src/trigger/`, `packages/ui/read-mode/`, `packages/story-engine/{bible,stages,export,contract,providers}`, or an existing function in `packages/story-engine/store/`.
- Colours, radii, and fonts only through the token utilities (`bg-swi-*`, `text-swi-*`, `border-swi-*`, `rounded-swi-*`, `font-display`). No colour literal. No price or credit cost typed anywhere.
- Every control is at least `min-h-swi-touch`. Phone first; nothing overflows at 360 wide. A selected state shows with an outline or a fill and an ARIA state, never colour alone. Text on its background reaches 4.5:1.
- Product copy: never "user", "generate", "viewer", "story prompt"; no emoji; no vendor or model name (only "Google", "Chrome", "Safari" are allowed). English only.
- Nothing asks for, stores, or displays a fact about a child.
- Logs carry a code and a message, never an email address, a sign in code, or a token.
- Named function components; default exports only where Next.js needs them. Server components by default. Merge classes with `cn()` from `@swistory/ui/lib/utils`. In the app import through `@/`; across packages by package name.
- Tests sit beside their source; a component test starts with `/** @vitest-environment jsdom */`. No test reaches Supabase or the network. Do not loosen lint, typecheck, or test settings, and do not weaken a guard in `tests/`.
- Dynamic params and `searchParams` are Promises in Next 16. Next's own docs are in `node_modules/next/dist/docs`.
- Commit with the author git is already set to, scope `creator-shell`, with the two attribution lines the session gives. Never push.
- Run slow checks side by side: `npm run lint & npm run typecheck & npx vitest run & wait`.

## Review Focus

1. **A return path that only looks local** (`/.//evil.com`, `/a/..//evil.com`, a tab inside `//`). Expected: `/books`, because the parsed path, not the raw text, is what is checked and returned. Pinned in Task 4.
2. **A signed out person presses a button on a page left open overnight.** A server action posts; the proxy must not turn it into a broken redirect of the post. Expected: the action's own gate sends them to sign in, and back to the page. Pinned in Task 4.
3. **Two switches pressed one after the other in Settings.** Expected: both are kept; one write never puts the other's old value back. Pinned in Task 9 (the row is locked while it is read and written).
4. **A book deleted in another tab while the account is being deleted, or a second press after a failure midway.** Expected: a book already gone is not a failure, and the run carries on. Pinned in Task 9.
5. **A returning grown-up when only one document's version moved.** Expected: one box, for that document, and the other acceptance untouched. Pinned in Tasks 2 and 5.

## Calls made by the builder

Each is **(my call)** and goes in the handoff file.

1. A card's three missing facts are really one: item 2's `listBooks` already returns the page count and the last change. The new store read, `listBookCards`, adds the age band and changes no existing function.
2. The proxy lets a post that carries Next's `next-action` header through (session refreshed, path header set), signed in or out: the action's own gate answers. Any other signed out non-GET is redirected with 303.
3. The proxy sends a signed in visit away from `/sign-in` only for GET and HEAD, so a form posted from another tab still finishes.
4. The gate sends a visit with no claims to `/sign-in?next=<path>`, not to a bare `/sign-in`.
5. `/consent` shows only the boxes still outstanding, and a grown-up with none outstanding goes on to `next`. With one box the message is "Tick the box to continue."
6. The select is a native `<select>`: it is the better control on a phone and works with no script.
7. `mock:fail`, `mock:refuse`, and `mock:slow` count as mocks for the Sample mode badge.
8. The sample files are cached for a week, not for ever: item 2's file names do not change when a picture does.
9. Loading states are given to the signed in pages, which wait on the database; public pages wait on nothing. One error page with a retry covers the app.
10. When a book's files cannot all be removed, the log names the book's id, since its files sit under `books/<id>/` and the rows that named them are gone.
11. `supabase-server.ts` and `supabase-browser.ts` stay as they are.
12. The cover on a card is the art without the drawn title, because the title stands under it.

## File Structure

| Place | Holds |
|---|---|
| `packages/shared/lib/env/` | `supabaseConfigured()`, `supabaseSecretKey()`, `turnstileSiteKey()`, `vercelEnv()` |
| `packages/shared/lib/auth/` | `claims.ts`, `email-code.ts`, `google.ts`, `end-session.ts`, `refresh-session.ts`, `admin.ts`, `recent.ts` |
| `packages/shared/lib/legal/` | `index.ts` (re-exports), `versions.ts`, `consent.ts` |
| `packages/story-engine/store/cards.ts` | `listBookCards` |
| `packages/ui/components/` | `input`, `field`, `checkbox`, `switch`, `select`, `badge`, `card`, `menu`, `alert` |
| `apps/creator/src/proxy.ts` | The proxy |
| `apps/creator/src/server/` | `safe-next.ts`, `site-origin.ts`, `go-to.ts`, `gate.ts`, `public-paths.ts`, `book-files.ts`, and one `*-actions.ts` per subject |
| `apps/creator/src/lib/` | Messages, legal text, setting choices, age and state labels |
| `apps/creator/src/components/` | Header, steps, shell, plain bar, forms, book card, stand-in reader |
| `apps/creator/src/app/` | Pages and route handlers |
| `apps/creator/src/testing/` | Test helpers (a redirect that can be read, a test database for `getDb`) |

---

### Task 1: The sign in service and the env values

**Files:**
- Modify: `packages/shared/lib/env/{schema,index}.ts`, `packages/shared/lib/env/env.test.ts`, `.env.example`, `packages/shared/package.json`
- Create: `packages/shared/lib/auth/{claims,email-code,google,end-session,refresh-session,admin,recent}.ts` with tests beside them

**Interfaces:**
- Consumes: `createSupabaseServerClient()` from `lib/auth/supabase-server.ts`; `clientEnv()`, `parseEnv`.
- Produces, exported as `@swistory/shared/auth/<file name>`:

```ts
// env (from "@swistory/shared/env")
supabaseConfigured(): boolean            // both NEXT_PUBLIC_SUPABASE_* values are non-empty; never throws
supabaseSecretKey(): string | null
turnstileSiteKey(): string | null
vercelEnv(): { VERCEL_ENV?: string; VERCEL_BRANCH_URL?: string }
// auth/claims
type SessionClaims = { sub: string; email: string | null; amr: unknown }
getClaims(): Promise<SessionClaims | null>            // React cache; null when not configured
// auth/email-code
type SendCodeResult = "ok" | "captcha_failed" | "rate_limited" | "send_failed"
sendEmailCode(input: { email: string; captchaToken?: string }): Promise<SendCodeResult>
type VerifyCodeResult = "ok" | "code_invalid" | "rate_limited"
verifyEmailCode(input: { email: string; code: string }): Promise<VerifyCodeResult>
// auth/google
startGoogleSignIn(input: { redirectTo: string }): Promise<{ url: string } | null>   // null: it failed, and was logged
finishGoogleSignIn(code: string): Promise<boolean>
// auth/end-session
endSession(): Promise<void>
// auth/refresh-session
const PATH_HEADER = "x-swistory-path"
refreshSession(request: NextRequest): Promise<{ signedIn: boolean; response: NextResponse; redirectTo(url: URL, status?: 303 | 307): NextResponse }>
// auth/admin
getAuthAdmin(): { deleteAccount(id: string): Promise<void> } | null    // deleteAccount throws on failure
// auth/recent
signedInRecently(claims: Pick<SessionClaims, "amr">, nowSeconds: number): boolean
```

- [ ] **Step 1: Write the failing tests** (mock `@supabase/ssr`, `@supabase/supabase-js`, and `next/headers` as `supabase.test.ts` does):
  - env: `supabaseConfigured()` is false with none, with one, and with empty strings, true with both, and never throws; the secret key and the site key are null when unset or empty.
  - with no Supabase values: `getClaims()` is null and `refreshSession` reports `signedIn: false`, and neither builds a client.
  - `getClaims`: returns `sub`, `email`, `amr`; null when Supabase returns an error or no data.
  - `sendEmailCode`: calls `signInWithOtp({ email, options: { shouldCreateUser: true, captchaToken } })`; `over_email_send_rate_limit` and `over_request_rate_limit` are `rate_limited`; `captcha_failed` is `captcha_failed`; anything else, and a thrown error, is `send_failed`, logged with its code and message, and the log holds no email address even when the message does.
  - `verifyEmailCode`: calls `verifyOtp({ email, token: code, type: "email" })`; `otp_expired` is `code_invalid` and is not logged; the rate limit codes; anything unexpected is `code_invalid` and logged.
  - `startGoogleSignIn`: `signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } })`; returns its url; null on an error or no url. `finishGoogleSignIn`: `exchangeCodeForSession(code)`; false on an error.
  - `endSession`: `signOut({ scope: "local" })`, then every cookie starting `sb-` is deleted and no other; the cookies still go when `signOut` returns an error and when it throws.
  - `refreshSession`: the passed-on request carries `x-swistory-path` with path and query (read it from the response's `x-middleware-request-x-swistory-path` header); a forged value is overwritten; when Supabase sets cookies during `getClaims`, the response sets them with their options, the passed-on request carries the new values, and `redirectTo(url)` carries the same cookies and the headers Supabase gave (`setAll`'s second argument); cookies from two `setAll` calls are both kept; a thrown error reads as signed out.
  - `getAuthAdmin`: null with no secret key; otherwise `createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } })` and `auth.admin.deleteUser(id)`; an error is thrown, except `user_not_found`, which means it is already gone.
  - `signedInRecently`: newest timestamp in the list decides; exactly 15 minutes is recent, one second more is not; a missing list, an empty list, a list of strings, and a timestamp more than a minute in the future are not recent.
- [ ] **Step 2: Run them, see them fail:** `npx vitest run packages/shared`
- [ ] **Step 3: Implement.** A single private helper logs a failure (`console.error` with code and message, with anything shaped like an email address removed). `.env.example` gets `SUPABASE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, each saying where it comes from and what happens when it is unset; the Supabase comment loses "(roadmap item 3)". `VERCEL_*` is not listed there.
- [ ] **Step 4: Run the tests, lint, and typecheck; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): the sign in service behind plain functions`

### Task 2: Consent, and what a book card needs

**Files:**
- Create: `packages/shared/lib/legal/{index,versions,consent}.ts`, `consent.test.ts`; `packages/story-engine/store/cards.ts`, `cards.test.ts`
- Modify: `packages/shared/package.json` (`"./legal"`), `packages/story-engine/store/index.ts` (one export line)

**Interfaces:**
- Consumes: `createTestDb`, `addAuthUser`, `ensureAccount`, `listBooks`, `accounts`, `consentEvents`, `books`.
- Produces:

```ts
// @swistory/shared/legal
TERMS_VERSION = "2026-12-24"; PRIVACY_VERSION = "2026-12-24"
TERMS_EFFECTIVE = "December 24, 2026"; PRIVACY_EFFECTIVE = "December 24, 2026"
LEGAL_DRAFT: boolean = true
BUSINESS_NAME: string | null = null; CONTACT_ADDRESS: string | null = null
type ConsentState = { termsVersion: string | null; privacyVersion: string | null }
outstandingConsent(account: ConsentState): ConsentDocument[]    // in the order terms, privacy
needsConsent(account: ConsentState): boolean
recordConsent(db: Db, input: { accountId: string; termsVersion: string; privacyVersion: string; userAgent: string | null }): Promise<ConsentDocument[]>
// @swistory/story-engine/store
type BookCard = BookSummary & { ageBand: AgeBand }
listBookCards(db: Db, ownerId: string): Promise<BookCard[]>
```

- [ ] **Step 1: Write the failing tests.** Consent, on `createTestDb`: a new account gets two events and both versions and times; again with the same versions adds nothing, returns `[]`, and leaves the accepted times alone; with only the terms version moved, one new event and only the terms columns change; an event already there for a version the account does not show does not fail, and the account is brought up to date; the user agent is cut to 512 characters and may be null; a failure in the transaction leaves neither the event nor the account changed; an unknown account throws; `needsConsent` and `outstandingConsent` for null, old, and current versions. Cards: the same order and fields as `listBooks` with each book's own age band; only the owner's; an owner with none gives `[]`.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** `recordConsent` locks the account row (`for("update")`), inserts with `onConflictDoNothing`, then updates the account. `listBookCards` calls `listBooks` and one read of `id, ageBand`, and leaves out a book that went in between. Above each version constant a comment says why it last moved (first version).
- [ ] **Step 4: Run the tests, lint, and typecheck; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): consent per document and version, and the book card read`

### Task 3: The shared form parts

**Files:**
- Create in `packages/ui/components/`, each with a test: `input.tsx`, `field.tsx`, `checkbox.tsx`, `switch.tsx`, `select.tsx`, `badge.tsx`, `card.tsx`, `menu.tsx`, `alert.tsx`
- Modify: `packages/ui/styles/theme.test.ts` only if a new text pair appears

**Interfaces:**
- Produces (props beyond the element's own; all take `className`):

```ts
Input(props: React.ComponentProps<"input">)                       // aria-invalid gives the danger border
Field({ label, hint?, error?, children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode })
        // a real <label htmlFor>; the error is role="alert"; describedBy names the hint and the error that are shown
Checkbox(props: base-ui Checkbox.Root props)                      // visible tick; box inside a target of min-h-swi-touch
Switch(props: base-ui Switch.Root props)                          // on and off differ by the thumb's place, not colour alone
Select(props: React.ComponentProps<"select">)                     // a native select
Badge({ tone?: "neutral" | "success" | "warning" | "accent", ...span })
Card({ as?: "div" | "section" | "li", ...props })                 // surface, 1.5px border, rounded-swi-card
Menu, MenuTrigger, MenuContent, MenuItem, MenuLinkItem            // on @base-ui/react/menu; keyboard and Escape work
Alert({ tone?: "danger" | "notice", ...div })                     // danger is role="alert"; notice is role="status"
```

- [ ] **Step 1: Write the failing tests**, one file per component, by role and by behaviour: a label press focuses the input; an error is an alert and is in the input's description; a checkbox and a switch toggle by click, by their label, and by Space, and submit their `name` in a form; the menu opens by press and by keyboard, closes on Escape, runs an item once, and a link item is a link; every interactive part has `min-h-swi-touch` or `size-swi-touch`; a class passed in wins.
- [ ] **Step 2: Run them, see them fail:** `npx vitest run packages/ui`
- [ ] **Step 3: Implement** in the shape of `button.tsx`, looks from mock screens 02, 03, and 19 (in `docs/superpowers/specs/2026-12-24-story-book-mock/mock/`). Check the base-ui parts' names in `node_modules/@base-ui/react/<part>/index.d.ts`. `"use client"` only where a part needs it. No `any`.
- [ ] **Step 4: Run the tests, lint, and typecheck; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): the shared form parts`

### Task 4: The proxy, the safe return path, and the gate

**Files:**
- Modify: `apps/creator/package.json` (add `@swistory/story-engine: "*"`, `drizzle-orm: "^0.45.4"`, `lucide-react: "^1.7.0"`, `server-only: "^0.0.1"`), `package-lock.json` (`npm install` with Node 24's npm; the diff must hold only the creator's own entry), `apps/creator/next.config.ts` (`transpilePackages` gains `@swistory/story-engine`)
- Create: `apps/creator/src/proxy.ts`, `src/server/{safe-next,site-origin,go-to,gate,public-paths}.ts`, `src/app/auth/ended/route.ts`, `src/testing/*`, tests beside each, and `src/server/gate-coverage.test.ts`

**Interfaces:**
- Consumes: Task 1's `refreshSession`, `PATH_HEADER`, `getClaims`, `endSession`, `vercelEnv`, `clientEnv`; Task 2's `needsConsent`; `ensureAccount`, `getDb`.
- Produces:

```ts
HOME = "/books"
safeNext(raw: unknown): string
siteOrigin(): string
goTo(path: string): never                                   // next/navigation redirect, with the typed routes cast in one place
withNext(path: "/sign-in" | "/consent", next: string): string   // `${path}?next=${encodeURIComponent(safeNext(next))}`
isPublicPath(pathname: string): boolean                      // from one exported list, PUBLIC_PATHS
type Account = typeof accounts.$inferSelect
getAccount(): Promise<Account>                               // cached per request
requireAccount(): Promise<Account>
isAccountGone(error: unknown): boolean                       // code 23503 on the error or anywhere in its `cause` chain
requestPath(): Promise<string>                               // the path header through safeNext
```

- [ ] **Step 1: Write the failing tests.**
  - `safeNext`: returns `/books` for `undefined`, `""`, `"books"`, `"https://evil.com"`, `"//evil.com"`, `"/\\evil.com"`, `"/\t/evil.com"`, `"/.//evil.com"`, `"/a/..//evil.com"`, `"/sign-in"`, `"/sign-in/"`, `"/sign-in?next=/books"`, a string over 2048 characters, and an array; returns `"/books?show=bible"`, `"/create?book=1&x=%2F"`, `"/"`, and `"/sign-in-help"` unchanged.
  - `siteOrigin`: without a trailing slash; `https://<branch address>` when `VERCEL_ENV` is `preview`; the site value in production even when the branch address is set.
  - The proxy, with `refreshSession` replaced or with only the Supabase client replaced: a signed out GET of `/books/abc?x=1` goes to `/sign-in?next=%2Fbooks%2Fabc%3Fx%3D1`; every "Anyone" address of section 7's table passes, and so does `/sign-in`; an address nobody listed, `/samples`, and `/termsx` are guarded; signed in GET `/sign-in?next=/settings` goes to `/settings` and with a bad `next` to `/books`; redirects keep refreshed cookies; the path header is set and a forged one overwritten; a signed out POST with `next-action` to `/settings` passes; a signed out plain POST redirects with 303; the `config.matcher` skips `/_next/static/x.js` and `/favicon.ico` and matches `/books`, `/books/a.png`, and `/`. With no Supabase values `/` passes and `/books` goes to sign in.
  - The gate, on `createTestDb` with `getClaims`, `headers`, and `next/navigation` replaced: no claims goes to sign in with the asked-for path; a missing row is made; a 23503 (raise it for real: claims for an id with no auth row) goes to `/auth/ended`; another database failure is thrown, not redirected; consent outstanding goes to `/consent?next=<path>`; a consented account comes back; a bad path header falls back to `/books`.
  - `/auth/ended`: no claims goes to `/sign-in`; an account whose row exists, and one whose row can be made, goes to `/books` and `endSession` is not called; on 23503 `endSession` is called, then `/sign-in?notice=account_missing`; any other failure is thrown and nobody is signed out.
  - `gate-coverage`: walks `src/app/**/page.tsx`, `src/app/**/route.ts`, and every file whose first statement is `"use server"`. Each page and route file must call `requireAccount(` or `getAccount(` in its own code (comments removed), and in an action file **each** exported async function must. The exempt list is short, by file (and by function for actions), and every entry must exist. Only `consent` and signing out may use `getAccount` in place of `requireAccount`. The checker is tested on made-up sources: a call in a comment does not count, one gated and one ungated action in a file fails, an exported arrow function is seen.
- [ ] **Step 2: Run them, see them fail:** `npx vitest run apps/creator`
- [ ] **Step 3: Implement.** `safeNext` parses against a fixed base, checks the origin, and returns the parsed `pathname + search + hash` only if that does not start with `//`. The gate-coverage exempt list may name only files that exist, so later tasks add their own public pages to it. `src/testing/` gives later tests: a `redirect` stand-in that throws an error holding its path, and a helper that points `getDb` at a test database.
- [ ] **Step 4: Run all tests, lint, typecheck, and `npm run build` with no env values; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): the proxy, the safe return path, and the gate`

### Task 5: The legal pages and consent

**Files:**
- Create: `apps/creator/src/lib/legal-text.tsx`, `src/components/{plain-bar,legal-page,consent-form}.tsx`, `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`, `src/app/consent/page.tsx`, `src/server/consent-actions.ts`, `src/server/session-actions.ts`, tests beside them
- Modify: `apps/creator/src/app/layout.tsx` (metadata `robots: { index: false, follow: false }`; Task 8's landing page overrides it), the gate-coverage exempt list

**Interfaces:**
- Consumes: Tasks 2, 3, 4.
- Produces:

```ts
PlainBar({ children? })                       // the wordmark linking to "/", children at the end
type ConsentFormState = { error: string } | null
acceptConsent(state: ConsentFormState, form: FormData): Promise<ConsentFormState>    // fields: terms, privacy ("on"), next
signOut(): Promise<never>                      // getAccount(), endSession(), then "/"
```

- [ ] **Step 1: Write the failing tests.** Legal pages: every section heading of section 12 in order, "Effective December 24, 2026", the draft notice while `LEGAL_DRAFT` and none when false, "swiStories" and the contact line while the blanks are null and the real values when set, no word the copy guard bans, no vendor name (check for Supabase, Cloudflare, Vercel, Resend, Anthropic, fal, PayMongo, Trigger). Consent page: both boxes unticked, each document a link with `target="_blank"` and `rel` including `noopener`, **Continue** disabled until every shown box is ticked, a sign out button; only the terms box when only the terms are outstanding; none outstanding goes to `next`. Action, on a test database: neither or one ticked gives "Tick both boxes to continue." and writes nothing (one outstanding: "Tick the box to continue."); both ticked writes the events with the request's user agent and goes to `safeNext(next)`; a database failure gives "We could not save your answer. Try again." and is logged; signed out goes to sign in; a redirect is never caught as a failure.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** The words of both documents are section 12's, verbatim, with "(the business)" and "(the contact line)" filled from the constants. The form works on `useActionState`.
- [ ] **Step 4: Run all tests, lint, and typecheck; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): the terms, the privacy notice, and consent`

### Task 6: Sign in

**Files:**
- Create: `apps/creator/src/app/sign-in/page.tsx`, `src/app/auth/callback/route.ts`, `src/server/sign-in-actions.ts`, `src/lib/sign-in-messages.ts`, `src/lib/in-app-browser.ts`, `src/components/{sign-in-form,google-button,captcha}.tsx`, tests beside them
- Modify: the gate-coverage exempt list

**Interfaces:**
- Consumes: Tasks 1, 3, 4, 5.
- Produces:

```ts
type SignInErrorCode = "invalid_email" | "captcha_failed" | "rate_limited" | "send_failed" | "code_invalid" | "google_cancelled" | "google_failed"
SIGN_IN_ERRORS: Record<SignInErrorCode, string>; SIGN_IN_NOTICES: Record<"account_deleted" | "account_missing", string>
isInAppBrowser(userAgent: string | null): boolean
requestEmailCode(input: { email: string; captchaToken?: string }): Promise<{ status: "code_sent"; email: string } | { status: "error"; code: SignInErrorCode }>
verifyEmailCode(input: { email: string; code: string; next: string }): Promise<{ status: "error"; code: SignInErrorCode }>   // redirects on success
signInWithGoogle(form: FormData): Promise<never>
Captcha({ siteKey, resetKey, onToken })        // onToken("") when a token expires, errors, or is reset
SignInForm({ next, siteKey, inAppBrowser })
```

- [ ] **Step 1: Write the failing tests.** Every line of section 8's screen, messages, actions, and captcha slot, with its exact copy:
  - Actions: a bad address, one over 320 characters, and a non-string are `invalid_email` and send nothing; the address is trimmed; with a site key set a missing, empty, or over-long token is `captcha_failed`; each service code passes through; codes `12345`, `1234567`, `12a456` are `code_invalid` without a call; success goes to `safeNext(next)`; Google's `redirectTo` is `<siteOrigin>/auth/callback?next=<encoded safe path>`; a null start goes to `/sign-in?error=google_failed`.
  - Callback: `error=access_denied` is `google_cancelled` and not logged; another `error` or `error_code` is `google_failed` and logged; no code at all is `google_failed`; a failed exchange is `google_failed`; success goes to `safeNext(next)`; `next` survives a failure.
  - Page: heading and lines; known `?error=` and `?notice=` codes shown, unknown and prototype names (`constructor`) ignored, repeated values ignored; with no Supabase values "Sign in is not set up on this computer." and no form; the in-app hint for a Facebook, Instagram, TikTok, and Line user agent and not for Chrome or Safari.
  - Form: the email step to the code step; the address is never in the URL; the code field's `inputMode`, `autoComplete`, `maxLength`; "Resend code" disabled for 60 seconds with the seconds shown and enabled after, and again after each send; "Use a different email" goes back with the address kept; each message beside its field as an alert; both steps submit with Enter; a send in progress disables its button; **Copy link** copies the page's address and says so; **Show Google anyway** brings the button back.
  - Captcha: no key gives no script and no gate; with a key the send button is disabled with "Checking your browser before we send a code…" until a token arrives, an expired token disables it again, and each send resets the widget; the script is added once.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** The code step's countdown is measured from the time of the send, not by counting ticks. The script address appears only in `captcha.tsx`.
- [ ] **Step 4: Run all tests, lint, typecheck, and build; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): sign in by email code or Google`

### Task 7: The header, the placeholders, and the reading pages

**Files:**
- Create: `apps/creator/src/components/{creator-shell,steps,account-menu,book-reader}.tsx`, `src/lib/{sample-mode,labels}.ts`, `src/server/book-files.ts`, `src/app/(creator)/{books,create,settings,books/[bookId]}/page.tsx`, `src/app/(creator)/loading.tsx`, `src/app/books/[bookId]/read/{page,loading}.tsx`, `src/app/sample/page.tsx`, `src/app/sample-files/[...key]/route.ts`, `src/app/error.tsx`, `src/app/not-found.tsx`, tests beside them
- Modify: `apps/creator/next.config.ts` (`outputFileTracingIncludes` for the sample file route), the gate-coverage exempt list

**Interfaces:**
- Consumes: Tasks 2 to 5; `providerEnv()`, `getBook`, `toBookView`, `sampleBook`, `withSampleFiles`, `createMemoryStore`, `getBookFiles`, `accountSettingsSchema`.
- Produces:

```ts
type Step = "idea" | "review" | "read" | "share"
CreatorShell({ account, step?, children })                     // account: Pick<Account, "pictureCredits" | "videoCredits">
isSampleMode(env: ProviderEnv): boolean
KIND_LABELS: Record<StoryKind, string>                         // "Bible story", "Character-building"
ageLabel(band: AgeBand): string                                // "Ages 3 to 5"
sampleFileUrl(key: string): string                             // "sample/cover.png" -> "/sample-files/cover.png"
bookFiles(): FileStore                                         // getBookFiles({ urlForSample: sampleFileUrl })
BookReader({ book, settings, backHref }: { book: BookView; settings: Pick<AccountSettings, "movement" | "tapSounds" | "autoPageTurn">; backHref: "/" | "/books" })
```

- [ ] **Step 1: Write the failing tests.** Header (section 9): the wordmark links to `/books`; both balances come from the account and are named in full for a screen reader ("12 picture credits", "0 video credits") and are not links; the menu holds My books, Settings, and Sign out, and Sign out calls the action; no "Credits" link; no steps with no `step`; for each `step`, earlier ones done with a tick and the word "done" for a screen reader, the current one `aria-current="step"`, later ones plain, none a link; "Sample mode" on mocks and not with one real provider. Placeholders: heading, "This part of swiStories is being built.", a link to My books, and the gate called. Reading: `/sample` renders signed out with the sample's title, every page's words and picture, "Luke 15:3-7", its questions under "Talk about it", and a way back to `/`; the picture addresses start `/sample-files/`; a book of another owner, a book not approved, an unknown id, and an id that is not a uuid each go to `/books`; the owner's approved book renders with a way back to `/books`. A character-building book shows no "Bible story" and shows its closing verse reference. Sample files: a picture and a sound are served with their type and `public, max-age=604800`; an unknown key, `../package.json`, and an empty key are 404. The error page shows "Try again" and calls its retry; it does not show the error's own message.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** `/books` and `/settings` hold the gate, the shell, and a heading; Tasks 8 and 9 fill them. Pictures use `next/image` with `unoptimized` and their own width and height. The reading pages carry no creator header. Pictures have alternative text that names the page, never the drawing prompt.
- [ ] **Step 4: Run all tests, lint, typecheck, and build; all pass.** After the build, `.next/server/app/sample-files/[...key]/route.js.nft.json` names the sample files.
- [ ] **Step 5: Commit** `feat(creator-shell): the header, the placeholders, and the reading pages`

### Task 8: My books and the landing page

**Files:**
- Modify: `apps/creator/src/app/(creator)/books/page.tsx`, `src/app/page.tsx`, `src/app/page.test.tsx`
- Create: `apps/creator/src/components/book-card.tsx`, `src/lib/book-filters.ts`, tests beside them

**Interfaces:**
- Consumes: `listBookCards`, `bookFiles`, `KIND_LABELS`, `ageLabel`, `CreatorShell`, `PlainBar`, `getClaims`, `sampleBook`, `sampleFileUrl`.
- Produces: `type BookFilter = "all" | "bible" | "character" | "unfinished"`; `readFilter(show: unknown): BookFilter`; `BookCardTile({ book, coverUrl }: { book: BookCard; coverUrl: string | null })`.

- [ ] **Step 1: Write the failing tests.** My books (section 10), on a test database: empty shows the two lines and both links and no grid; one card for each of the five states with the table's exact badge, button, and address (`4 of 10 to check` is pages not yet approved of the page count); "Untitled story"; the kind and age badges; the cover from `urlFor`, and a tinted block with no broken picture when there is none; each filter shows only its books, marks itself `aria-current`, and keeps its address; an unknown `?show=` is all; a filter that hides every book says so and links to All books; the last tile links to `/create`; another grown-up's books never show. Landing (section 11): the exact copy; the bar signed out and signed in; the sample card's title, reference, and ages equal `sampleBook`'s; four steps with "We write the story plan"; the three audiences with the mock's lines; the footer and its two links; `metadata.robots` allows indexing; no "Imagine it", no "Users are responsible", no "story prompt"; renders with no Supabase values.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** One column at 360, two from `sm`, four from `lg`. The landing page is rendered on request (`export const dynamic = "force-dynamic"`), since its bar depends on who is there. Buttons that go somewhere are links with `buttonVariants`, and each card's button names its book for a screen reader.
- [ ] **Step 4: Run all tests, lint, typecheck, and build; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): My books and the landing page`

### Task 9: Settings and deleting the account

**Files:**
- Modify: `apps/creator/src/app/(creator)/settings/page.tsx`
- Create: `apps/creator/src/lib/setting-choices.ts`, `src/server/{settings-actions,delete-account-actions}.ts`, `src/components/{settings-form,delete-account}.tsx`, tests beside them

**Interfaces:**
- Consumes: `accountSettingsSchema`, `requireAccount`, `getClaims`, `signedInRecently`, `getAuthAdmin`, `listBooks`, `deleteBook`, `BookStoreError`, `jobs`, `bookFiles`, `endSession`, `signOut`.
- Produces:

```ts
type Choice = { id: string; name: string; description: string }
VOICE_CHOICES: readonly Choice[] = []        // item 12 adds its lines here
JESUS_CHOICES: readonly Choice[] = []        // item 11 adds its lines here
saveSetting(change: { field: "translation" | "voiceId" | "jesusDepiction" | "movement" | "tapSounds" | "autoPageTurn"; value: unknown }): Promise<{ status: "saved" } | { status: "error" }>
type DeleteResult = { status: "error"; code: "email_mismatch" | "sign_in_again" | "not_switched_on" | "still_making" | "failed" }
deleteAccount(input: { email: string }): Promise<DeleteResult>     // redirects on success
signInAgain(): Promise<never>                 // getAccount(), endSession(), then /sign-in?next=/settings
```

- [ ] **Step 1: Write the failing tests.** Settings (section 10's table): each control saves its one field and leaves the other five as they were; an unknown field, a wrong type, and a voice not in the list are refused and write nothing; two saves at once both land; an empty `settings` column reads as the defaults; "Saved" appears by its section as a status; an error puts the control back and offers **Try again**, which sends the same change; English is chosen, and Tagalog and Cebuano say "Coming later" and cannot be pressed; the voice and Jesus sections are absent while their lists are empty and present when given lists. Delete: the panel's copy (what goes, what stays); then, in the order of section 10, each refusal with its exact message removes nothing (count the books, the files, and the calls to the admin after each): wrong email, old sign in, no admin, a `making` book, a job `queued`, a job `running`; a `done` job does not block; the email matches ignoring case and outer spaces; the happy path with two books removes every file, calls `deleteAccount` with the account's id, then `endSession`, then goes to `/sign-in?notice=account_deleted`; another account's books are untouched; a file failure midway gives "We could not delete everything. Try again.", logs the book's id, does not call the admin, and a second run finishes; a book gone in between is not a failure; an admin failure gives the same message and keeps the session; "sign in again" offers the button that calls `signInAgain`.
- [ ] **Step 2: Run them, see them fail.**
- [ ] **Step 3: Implement.** `saveSetting` runs in one transaction with the account row locked. A change is validated field by field: never `accountSettingsSchema.partial()`, whose defaults would reset the other fields.
- [ ] **Step 4: Run all tests, lint, typecheck, and build; all pass.**
- [ ] **Step 5: Commit** `feat(creator-shell): Settings and deleting the account`

### Task 10: The context files, and a walk through the built app

**Files:**
- Modify: `apps/creator/AGENTS.md`, `packages/shared/AGENTS.md`, `packages/ui/AGENTS.md`, `packages/story-engine/AGENTS.md` (one line for `cards.ts`), `CHANGELOG.md` (one line), `docs/superpowers/roadmap.md` (item 3's row and section only)
- Create: `docs/superpowers/plans/2026-12-24-creator-shell-handoff.md`

- [ ] **Step 1:** Build and start the app with no env values and look at each public page in the browser at 1280 and at 360 wide: no overflow, no console error, a signed out `/books?show=bible` lands on `/sign-in?next=...`.
- [ ] **Step 2:** Update the context files for what the item added; the roadmap row reads "Ready for terminal" and the section names the plan and the handoff.
- [ ] **Step 3:** Write the handoff file with the parts the roadmap's stage 1 lists.
- [ ] **Step 4:** Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run db:check`, and `npm run build`; all pass.
- [ ] **Step 5: Commit** `docs(creator-shell): the context files and the handoff`
