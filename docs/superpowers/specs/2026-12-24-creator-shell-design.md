# Sign in and the creator shell

Roadmap item 3. Written 2026-12-24 in a terminal session with the engineer. The cloud session that builds this item starts from this file: it writes the plan and builds, and it does not redo the design.

Lines marked **(my call)** were chosen by the agent. Everything else was decided by the engineer in the brainstorm of 2026-12-24, or comes from the direction design (`2026-12-24-new-direction-design.md`), the roadmap, or item 2's design (`2026-12-24-book-contract-design.md`).

This item needs item 2 merged. It uses item 2's `ensureAccount`, `listBooks`, `getBook`, `deleteBook`, `toBookView`, `getBookFiles`, `readSampleFile`, `sampleBook`, the `accounts` and `consent_events` tables, and the account settings schema, under the names item 2 gave them. Where this file names a column or a field that item 2 built under another name, item 2's name wins and nothing else changes.

## 1. Why

The creator app has one placeholder page and no way in. Every later screen (Create, Review, Credits) needs a signed in grown-up, a frame to sit in, and a place to come back to. This item builds the front door and the frame:

- a grown-up signs in by email code or Google and agrees to the terms and the privacy notice;
- a signed out visit to a creator page goes to sign in, and comes back to the page that was asked for;
- the header, My books, Settings, and the landing page exist, on a phone first;
- every button on those screens has somewhere to go, so items 8, 9, and 13 only fill rooms in.

SwiVerse (`D:\Project\swiverse` on the engineer's computer) has this flow working. A cloud session cannot see it, so what is copied from it is written out here.

## 2. Goals, non-goals, anti-goals

**Goals**

- A new visitor signs in on the dev project, ticks the two consent boxes, and lands on an empty My books.
- A signed out visit to any creator page that is not public goes to sign in and returns after it.
- Consent is recorded per document and per version, and a new version asks again for that document only.
- A grown-up can delete their account and their books from Settings, and the privacy notice says so truthfully.
- Lint, typecheck, test, and build still need no environment value. Every test runs with no Supabase project.

**Non-goals**

- Create, the making screen, Review, Cover, Characters (items 8 and 9). This item leaves a one-line placeholder page at each address.
- The Credits page, buying credits, and making the balances pressable (item 13).
- Read mode itself (item 4). This item builds the two pages Read mode will sit in, with a plain stand-in.
- swistories.com's own sign in page (item 14). It reuses what this item puts in `packages/shared`.
- Changing an email address, linking a second sign in method, a display name editor, passwords.
- Deleting a single book from My books **(my call)**: the mock has no such button; it comes with item 9's screens.

**Anti-goals** (a failure even if it works)

- A signed in page or a server action that works for a visitor who is signed out or has not consented.
- Anything that asks for, or stores, a fact about a child.
- A vendor or model name in what a person reads, the legal pages included. The rule is about the services that make and hold things. "Google" as a way to sign in, and "Chrome" and "Safari" as browsers to open, are named, because a person has to recognise them.
- A colour, a price, or a credit cost typed in a component.
- A page that reads an env value at import, so that the build needs one.

## 3. Approaches

How sign in and the guarding are built. The engineer picked the first.

1. **SwiVerse's way: the server signs in, and every page checks for itself (picked).** The email code and Google run as server actions; Google comes back through a callback route. A proxy refreshes the session and redirects signed out visits. Every signed in page and action also calls one gate function, which is the authority. The cost is one gate call to remember per page; a repo test catches a page without it (section 15).
2. **The proxy as the only guard.** Less code per page, but a server action can be called without passing a page's guard, consent would ride in a cookie that can go stale, and Next.js advises against relying on the proxy alone.
3. **Sign in from the browser.** Fewer server files, but a signed out visitor sees the page flash before being moved, and the account row and the consent record would be written from the browser.

Two places where SwiVerse's code cannot be copied, because item 2's design forbids them: SwiVerse makes the profile row with a database trigger and records consent through a SQL function. Here the gate calls `ensureAccount`, and consent is written with Drizzle in one transaction (section 8).

## 4. What the item owns

The roadmap gives item 3 `apps/creator/` (sign in, shell, landing, My books, Settings) and `packages/shared/lib/auth/`. The work also needs these **(my calls)**; no other open item owns them:

| Place | Why |
|---|---|
| `packages/shared/lib/legal/` (new) | The two version constants and the consent functions, so item 14's sign in uses the same ones. |
| `packages/shared/lib/env/`, `.env.example` | Two new values (section 13). Each item adds its own lines only. |
| `packages/shared/package.json` | The new `exports` subpaths. |
| `packages/ui/components/` | The shared form parts this item needs (an input, a field with its label, a checkbox, a switch, a select, a badge, a card, a menu, an alert), added with shadcn `base-nova` and restyled with the tokens. Item 4 owns `packages/ui/read-mode/` only, so the two do not meet. |
| One new file in `packages/story-engine/store/` | Only if `listBooks` does not return what a My books card needs (section 10). Item 2's design allows a later item one read in a file of its own. |
| `apps/creator/src/app/create/`, `apps/creator/src/app/books/[bookId]/` | A placeholder page each. Items 8 and 9 replace them. |
| `apps/creator/src/app/sample/`, `apps/creator/src/app/books/[bookId]/read/`, the sample file route | The roadmap gave the creator's Read page to no item. The engineer gave it to this one (section 11). |
| `tests/copy.test.ts`, `tests/env-access.test.ts` | Only if a guard needs one line for what this item adds. Fix the code first; a guard changes only to learn about a new folder. |

A new dependency goes in the package that uses it. `package-lock.json` changes with it.

## 5. Where things live

Folder names inside a package and the files inside each folder are the builder's, as long as the exports below exist.

| Place | Holds |
|---|---|
| `packages/shared/lib/auth/` | Everything that touches Supabase Auth, behind plain functions (section 6). The only folder that imports `@supabase/ssr` or `@supabase/supabase-js`. |
| `packages/shared/lib/legal/` | `TERMS_VERSION`, `PRIVACY_VERSION`, their effective dates, `LEGAL_DRAFT`, `needsConsent`, `recordConsent` (section 8). |
| `apps/creator/src/proxy.ts` | The proxy (section 7). |
| `apps/creator/src/server/` | The gate, the safe return path, and the server actions: sign in, consent, settings, delete account. |
| `apps/creator/src/app/` | The pages (section 7's table). |
| `apps/creator/src/components/` | The header, the steps, the book card, the stand-in reader, the forms. |
| `apps/creator/src/lib/legal-text.tsx` (or a folder) | The words of the terms and the privacy notice (section 12). |

## 6. The sign in service, in `packages/shared/lib/auth`

The app never imports a Supabase package. It calls these, exported as `@swistory/shared/auth/<name>` subpaths. Server files start with `import "server-only"`. The builder checks the current Supabase docs for each call before writing it; the calls below are the ones SwiVerse uses today.

| Function | Does | Supabase call |
|---|---|---|
| `getClaims()` | The verified session claims for this request, or null. Wrapped in React's `cache`, so it runs once per request. Claims carry `sub` (the account id), `email`, and `amr` (how and when the person signed in). | `auth.getClaims()`, which checks the session token against the project's signing keys |
| `sendEmailCode({ email, captchaToken })` | Sends a six digit code. Makes the sign in record if the email is new. Returns `ok` or an error code: `captcha_failed`, `rate_limited`, `send_failed`. | `auth.signInWithOtp({ email, options: { shouldCreateUser: true, captchaToken } })` |
| `verifyEmailCode({ email, code })` | Starts the session. Returns `ok`, `code_invalid` (Supabase reports a wrong code and an expired one alike, as `otp_expired`), or `rate_limited`. | `auth.verifyOtp({ email, token, type: "email" })` |
| `startGoogleSignIn({ redirectTo })` | Returns Google's address to send the browser to. The proof for the return trip is left in a cookie. | `auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } })` |
| `finishGoogleSignIn(code)` | Swaps the code from the callback for a session. | `auth.exchangeCodeForSession(code)` |
| `endSession()` | Signs this device out only, then removes every cookie whose name starts with `sb-`, even if the sign out call fails (the session may belong to a deleted account). Callable only from an action or a route handler. | `auth.signOut({ scope: "local" })` |
| `refreshSession(request)` | For the proxy: builds the Supabase client on the request's cookies, refreshes the session, and returns `{ signedIn, response, redirectTo(url) }` (section 7). | `createServerClient` with `getAll` and `setAll` |
| `getAuthAdmin()` | Returns `{ deleteAccount(id) }` when `SUPABASE_SECRET_KEY` is set, and null when it is not. The one place the secret key is used. | `createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } }).auth.admin.deleteUser(id)` |
| `signedInRecently(claims, nowSeconds)` | True when the newest `timestamp` in the claims' `amr` list is within 15 minutes. A missing or empty list is not recent. | none |

Rate limit errors are the Supabase codes `over_email_send_rate_limit` and `over_request_rate_limit`. Anything unexpected is logged with its code and message (never an email address or a token) and returned as `send_failed` or `code_invalid`.

Input shapes, checked with Zod where the action receives them: an email is trimmed, a valid address, at most 320 characters; a code is exactly six digits; a captcha token is 1 to 2048 characters when one is expected; `next` is at most 2048 characters.

The existing `supabase-server.ts` and `supabase-browser.ts` stay or are folded into the above, as the builder finds cleaner. No client component needs the browser client in this item.

## 7. The pages and who can open them

| Address | What it is | Who |
|---|---|---|
| `/` | The landing page | Anyone |
| `/terms`, `/privacy` | The two documents | Anyone |
| `/sample` | The sample book, to read | Anyone |
| `/sample-files/[...key]` | The sample book's pictures and sound | Anyone |
| `/sign-in` | Sign in | Signed out. A signed in visit goes on to `next`. |
| `/auth/callback` | Google's return | Anyone (it carries its own proof) |
| `/auth/ended` | Ends a session whose account is gone | Anyone |
| `/consent` | The two tick boxes | Signed in |
| `/books` | My books | Signed in and consented |
| `/books/[bookId]` | Placeholder for item 9 | Signed in and consented |
| `/books/[bookId]/read` | The grown-up's own book, to read | Signed in and consented, the owner only |
| `/create` | Placeholder for item 8 | Signed in and consented |
| `/settings` | Settings | Signed in and consented |

Route groups are the builder's. The reading pages are full screen and carry no creator header.

### The proxy

`apps/creator/src/proxy.ts` (Next 16's name for middleware). On each request it matches:

1. It calls `refreshSession(request)`, which refreshes the session cookie and passes the request on with one header added, `x-swistory-path`, holding the request's path and query. A value the browser sent under that name is overwritten.
2. **Public by list (my call).** The public addresses are the "Anyone" rows above. Every other address is guarded. SwiVerse lists what is guarded; here a page a later item adds is guarded unless someone lists it as public, which is the safer default. Item 13's webhook adds its own address to the list.
3. A signed out visit to a guarded address redirects to `/sign-in?next=<path and query>`.
4. A signed in visit to `/sign-in` redirects to `next`.
5. Every redirect copies the cookies Supabase set on the pass-through response, or the refreshed session is lost.

The matcher skips Next's own files and static files. The proxy reads env on first use, inside the function, so the build needs none.

### The safe return path

`safeNext(raw)` returns a path inside this app or the home, `/books`. It refuses anything empty, anything not starting with one `/`, anything starting with `//`, anything containing a backslash, anything that parses to another origin, and `/sign-in` itself. Every `next` value from a form, a query, or the header passes through it before a redirect.

`siteOrigin()` is `NEXT_PUBLIC_SITE_URL` without a trailing slash. On a Vercel preview it is `https://` and the branch address, from Vercel's own `VERCEL_ENV` and `VERCEL_BRANCH_URL` values, which are read in the env module like any other.

### The gate

In `apps/creator/src/server/`. The proxy is a convenience; the gate is the authority.

- `getAccount()`, cached per request: takes the claims (to `/sign-in` if there are none), reads the `accounts` row, and when it is missing calls `ensureAccount(db, { id, email })` and reads again. Only one failure means the account is gone **(my call)**: the database refusing the row because the sign in record no longer exists (a foreign key violation, Postgres code `23503`, which happens when the account was deleted on another device). Then it redirects to `/auth/ended`. Any other failure, such as the database being unreachable, is thrown to the error page and signs nobody out.
- `/auth/ended` is a route handler, because rendering cannot clear cookies. It checks for itself: with no claims it goes to `/sign-in`; if the account row exists, or `ensureAccount` can make it, it goes to `/books`; only on that same foreign key refusal does it call `endSession()` and go to `/sign-in?notice=account_missing`. So a link to it cannot sign out a healthy account, and there is no loop.
- `requireAccount()`: `getAccount()`, then, when `needsConsent(account)` is true, a redirect to `/consent?next=<the path from the x-swistory-path header, through safeNext>`.
- Every guarded page file and every server action calls `requireAccount()` itself, as its first step, and a page hands the account it gets to the shell. The shell does not call the gate for the page **(my call)**: the call is then visible in each file, and the test in section 15 only has to read that file. The exceptions, which call `getAccount()`: the consent page and its action, and sign out.
- **With no Supabase values set (my call).** `NEXT_PUBLIC_SUPABASE_URL` and its key are unset in a cloud session, in `ci`, and on a fresh clone. Then `getClaims()` returns null and `refreshSession` reports signed out, without building a client or throwing. So the public pages work, a guarded page goes to `/sign-in`, and the sign in screen shows one line in place of its forms: "Sign in is not set up on this computer." The env module gets a way to ask whether the two values are set without throwing.

## 8. Sign in and consent

### The sign in screen

From `mock/02-sign-in.html`, with the roadmap's email code in place of the mock's email link.

- Heading "Sign in to save your books". Under it: "For grown-ups. Children do not need an account to read."
- **Continue with Google**, as a form that posts to the action. Inside an in-app browser (the request's user agent matches `FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|musical_ly|BytedanceWebview|TikTok|\bLine\/`), Google refuses sign in, so the button gives way to "Open this page in Chrome or Safari to use Google.", a **Copy link** button, and **Show Google anyway**.
- "or" divider.
- **Email step:** an email field and **Email me a code**. On success the screen moves to the code step. The email stays in the component's state, never in the address bar.
- **Code step:** "We sent a 6 digit code to (email). It works for 10 minutes.", one field for the code (`inputMode="numeric"`, `autoComplete="one-time-code"`, six characters), **Sign in**, **Resend code** (disabled for 60 seconds after each send, showing the seconds left), and **Use a different email**.
- Under the card: "By continuing you will be asked to accept our Terms and Privacy Notice.", each a link.
- The same steps make a new account; the screen says so in one line: "New here? The same steps create your account. No password needed."

Messages, each shown with `role="alert"` beside what it is about:

| Code | Message |
|---|---|
| `invalid_email` | Enter a valid email address. |
| `captcha_failed` | We could not check that you are human. Try again. |
| `rate_limited` | Too many tries. Wait a minute and try again. |
| `send_failed` | We could not send the email. Please try again. |
| `code_invalid` | That code is wrong or has expired. |
| `google_cancelled` | Google sign in was cancelled. |
| `google_failed` | Google sign in did not work. Try again or use an email code. |

Notices, shown at the top of the screen from `?notice=`: `account_deleted` ("Your account and your books have been deleted.") and `account_missing` ("We could not load your account, so we signed you out. Sign in again."). Error codes Google's return puts in `?error=` are shown the same way. Only known codes are shown; anything else in the query is ignored.

### The actions

- `requestEmailCode`: checks the email (and the captcha token when the captcha is on), calls `sendEmailCode`, returns `code_sent` with the email or an error code.
- `verifyEmailCode`: checks the email, the code, and `next`; calls the service; on success redirects to `safeNext(next)`.
- `signInWithGoogle`: calls `startGoogleSignIn` with `redirectTo` set to `<siteOrigin>/auth/callback?next=<safeNext(next)>`, then redirects the browser to Google. On failure, to `/sign-in?error=google_failed`.
- `/auth/callback`: Google's errors arrive in the query, not after a `#`. `error=access_denied` means cancelled; any other `error` or `error_code` means failed and is logged. With a `code`, it calls `finishGoogleSignIn`; a failure there (expired, used twice, or opened in another browser so the cookie is missing) is `google_failed`. On success it redirects to `safeNext(next)`.
- `signOut`: `endSession()`, then the landing page.

No action makes the account row. The gate does, on the first guarded page, so both ways of signing in share one path.

### The captcha slot

The engineer's pick: built now, off until the keys are set.

- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is optional. Unset, there is no widget, no outside script, and no token; Supabase's own rate limits are the only guard.
- Set, one client component loads the widget's script and gives the form a token. That component is the only file that names the script's address (`https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`). It renders the widget explicitly, hands the form a fresh token, hands it an empty one when the token expires or errors, and resets after every send, because a token works once. While there is no token, the send buttons are disabled and the screen says "Checking your browser before we send a code…".
- Supabase checks the token itself once its captcha setting is on, so the app never calls the captcha service.
- The script loads on `/sign-in` only.

### Consent

SwiVerse's screen, the engineer's pick over the mock's one line.

- `/consent` shows two tick boxes, both unticked: "I am 18 or older and I agree to the Terms" and "I agree to the Privacy Notice", each document a link that opens in a new tab. **Continue** is disabled until both are ticked. A sign out link sits under it.
- The action takes the two boxes and `next`. Without both, it returns "Tick both boxes to continue." Otherwise it calls `recordConsent` and redirects to `safeNext(next)`. A failure to save returns "We could not save your answer. Try again."
- `recordConsent(db, { accountId, termsVersion, privacyVersion, userAgent })`, in `packages/shared/lib/legal`, in one Drizzle transaction: for each document whose version on the account differs from the current one, it adds a `consent_events` row (doing nothing if that account, document, and version is already there), then sets the account's accepted version and time for that document. The user agent is cut to 512 characters. It returns the documents that got a new event.
- `needsConsent(account)` is true when either accepted version differs from the current constant.
- The versions are dates, as text, and only move forward. Changing one sends every grown-up back to `/consent` once, for that document. Both start at `2026-12-24`. A comment above each constant records why it last moved.

## 9. The header

One header on every signed in page, the engineer's pick. A page renders it through one shell component, passing the account it got from `requireAccount()` and the current step or nothing; the shell reads the balances from that account.

```
Desktop, My books or Settings:
[swiStories]              My books  Settings   [12 picture · 0 video]   [menu]

Desktop, inside a book (items 8 and 9 pass the step):
[swiStories]  (1 Idea)-(2 Review)-(3 Read)-(4 Share)   [12 picture · 0 video]   [menu]

Phone, 360 wide:
[swiStories]                         [12 · 0]   [menu]
(1)-(2)-(3)-(4)                    <- a second row, only inside a book
```

- **The wordmark** links to `/books` **(my call)**. The mock's `UI-SPEC.md` sends it to the create screen, but My books is the grown-up's home, and "Make a new story" is one press from there.
- **The steps** are Idea, Review, Read, Share. The shell takes `step` as one of those four or nothing. Steps before the current one are shown done (the success colours and a tick), the current one filled in the primary colour, later ones plain. Each has its name as text for a screen reader, and the current one carries `aria-current="step"`. They are not links in this item. This item builds and tests the steps; no page of its own passes one.
- **The balances** show picture credits and video credits from the account row, each named in full on desktop and for a screen reader on a phone. They are text, not links, until item 13. Both show from the start, video at 0 until item 16.
- **The menu** holds My books, Settings, and Sign out. On desktop My books and Settings also sit in the bar. Credits joins the menu and the bar with item 13.
- **Sample mode.** When no real provider is set (every `PROVIDER_*` value unset or `mock`, read through item 2's env reader), a small badge beside the wordmark reads "Sample mode".
- Every control is at least `min-h-swi-touch`. Nothing in the header overflows at 360 wide.

The landing, sign in, consent, and legal pages use a plain bar: the wordmark, and on the landing page the links in section 11.

## 10. My books and Settings

### My books, `/books`

From `mock/03-my-books.html`.

- Heading "My books" and **Make a new story**, which goes to `/create`.
- **Filters:** All books, Bible stories, Character-building, Not finished. Each is a link that sets `?show=` (`bible`, `character`, `unfinished`), so the page works with no script and the filter survives a reload. The chosen one is filled with the accent colour and marked `aria-current`. Not finished means any state but `approved`.
- **A card per book**, newest change first: the cover picture (a flat tinted block when there is none), the title (or "Untitled story" before the story is written), a badge for the kind ("Bible story" or "Character-building"), a badge for who it is for ("Ages 3 to 5"), a state badge, and one button:

| Book state | Badge | Button | Goes to |
|---|---|---|---|
| `draft` | Draft idea | Keep writing | `/create?book=<id>` |
| `making` | Being made | See progress | `/books/<id>` |
| `failed` | Could not be made | Try again | `/books/<id>` |
| `in_review` | "4 of 10 to check" (pages not yet approved, of the page count) | Keep checking | `/books/<id>` |
| `approved` | Ready | Read | `/books/<id>/read` |

- The last tile in the grid is a dashed **Make a new story**.
- **Empty:** no grid. "You have no books yet. Your first story book starts with one idea.", **Make a new story**, and **See a sample book**. When a filter hides every book, one line says so and offers All books.
- The grid is one column at 360 wide, two from a small tablet, four on desktop.
- **The data.** `listBooks(db, account.id)` gives each book's id, title, kind, state, cover, and approved page count. A card also needs the age band, the page count, and the time of the last change. If item 2's `listBooks` does not return those, this item adds one read of its own in a new file in `packages/story-engine/store/`, returning the same summary with those three fields; it changes no existing function. The cover's address comes from `getBookFiles(...).urlFor`, never built by hand.

### Settings, `/settings`

From `mock/19-settings.html`. One card per section. Each control saves as it changes, through a server action that reads the settings with item 2's Zod schema, changes one field, and writes them back; a small "Saved" appears beside the section, and an error offers to try again.

| Section | In this item |
|---|---|
| Language | English, chosen. Tagalog and Cebuano are shown, not pressable, each marked "Coming later". Nothing is stored. |
| Read-aloud voice | Built as a row of choice cards fed by a list. The list is empty in this item, so the section is hidden. Item 12 fills the list with its three voices. |
| Bible verses | A select with World English Bible and King James Version. Under it: "Used for new books. A book keeps the translation it was made with." |
| Pictures of Jesus | Built the same way as the voice section, hidden while its list is empty. Item 11 fills it. |
| Read mode | Three switches: Gentle movement in pictures, Sounds when tapping, Turn the page by itself after reading. |
| Account | "Signed in as (email)." **Sign out**, and **Delete my account and books**. |

The two lists live in one file in the creator app, so items 11 and 12 each add their lines to it and touch nothing else here **(my call)**.

### Deleting the account

The engineer's pick: a working button in Release 1.

- The button opens a confirm panel: what goes (the account, every book, its pictures and sound), what stays ("a record of payments, with your name removed"), a field to type the account's email, and **Delete everything**.
- The action, in order:
  1. `requireAccount()`.
  2. The typed email must match the account's, ignoring case and outer spaces. Otherwise: "That does not match your email."
  3. The sign in must be recent (`signedInRecently`). Otherwise: "For your safety, sign in again and then delete." with a button that signs out and returns to `/settings` after sign in.
  4. `getAuthAdmin()` must not be null. If it is, the action stops before removing anything: "Deleting is not switched on here." This is what a computer with no secret key shows **(my call)**: a stand-in that removed the books but could not remove the sign in record would leave half an account.
  5. If any of the account's books is `making`, or the account has a row in `jobs` that is `queued` or `running` (read with Drizzle; a single page's new picture runs while its book is in review), it stops: "Something is still being made. Wait for it to finish, then delete." **(my call)**, so no job is left running for an account that is gone.
  6. For each of the account's books, `deleteBook(db, files, bookId)`, which removes its rows and its files. If one fails, the action stops with "We could not delete everything. Try again." and logs it; the books already removed stay removed, and trying again carries on.
  7. `deleteAccount(id)` on the admin. The database then removes the account row and everything else that is the person's, and keeps the money history with no name on it, as item 2 designed. On failure: the same message, logged.
  8. `endSession()`, then `/sign-in?notice=account_deleted`.
- SwiVerse removes files in a delayed background task. Here they are removed inside the request **(my call)**: the tasks folder is item 6's, and a creator's few books are small.

## 11. The landing page, reading, and the placeholders

### The landing page, `/`

From `mock/01-landing.html`, replacing the foundation's placeholder page.

- **Bar:** the wordmark; signed out, **Sign in** and **Make a story**; signed in, **My books**. Whether the visitor is signed in comes from `getClaims()`, read inside the page.
- **Hero:** "Story books for your child, made from your idea". "Bible stories and character-building stories with pictures, read-along narration and video. You check every page before your child sees it." **Make a story book** goes to `/create` (a signed out visitor passes through sign in and comes back). **See a sample book** goes to `/sample`.
- **The sample card:** the sample book's cover, its title, and "Sample book · (its reference) · Ages (its band)", all read from `sampleBook`, not typed. The mock says ages 6 to 8; the sample is for 3 to 5.
- **How it works**, four steps, with the foundation's wording ("story plan", not "story prompt").
- **Made for the grown-ups who read to children:** Parents, Teachers, Children's ministry, with the mock's lines.
- **Footer:** "Stories and pictures are made with AI and checked by you. Children read without an account.", and links to Terms and Privacy Notice.
- **The old tagline and the old footer disclaimer are gone (the engineer's call).** "Imagine it. It's real." read wrongly beside a Bible story. The old disclaimer spoke of publishing, which does not exist before item 18; what it said about responsibility is in the terms (section 12).
- The page is the only one search engines may index. Every other page asks not to be.

### The reading pages

The engineer's pick: this item owns them and ships a stand-in until Read mode exists.

- `/sample` reads `sampleBook`, turns it into a BookView with `toBookView` and the sample file route, and shows it.
- `/books/[bookId]/read` calls `requireAccount()`, then `getBook(db, bookId, { ownerId })`. No book, or a book that is not `approved`, goes to `/books` **(my call)**. My books offers Read only on a finished book, and Read mode is built against an approved book; whether a grown-up can preview a book they are still checking is item 9's to decide. Only the owner can open this page.
- `/sample-files/[...key]` serves `readSampleFile("sample/" + key)` with its mime type and a long cache time. A key that is not one of the sample's files is a 404. This is the `urlForSample` the app gives to `getBookFiles`.
- **The stand-in.** One component in the creator app with three props, `book` (a BookView of an approved book), `settings` (the three Read mode settings), and `backHref`, that shows the book plainly: the cover with its title, each page's picture above its words, and the end page with the reference and the Talk about it questions, with a way back (to `/` from the sample, to `/books` from a book). No movement, no voice, no tap. The end page's verse words are item 5's; the stand-in shows the reference only.
- **The swap.** Both pages render the book through that one component and nothing else, so that swapping it for item 4's Read mode is a change in one place per page. Item 4 has no design yet, so its props are not known here: the terminal stage fits the two pages to whatever item 4 built, and does the swap only if item 4 is merged (section 16). The cloud session builds no adapter for a component it cannot see.

### The placeholders

`/create` and `/books/[bookId]` are each one page inside the shell with a heading and "This part of swiStories is being built.", and a link back to My books. Both call `requireAccount()`. Items 8 and 9 replace the files.

## 12. The terms and the privacy notice

The engineer's pick: drafted here, read by him, each page carrying a draft notice until a legal review.

- `/terms` and `/privacy` are plain pages: a heading, "Effective (date)", and the sections below.
- While `LEGAL_DRAFT` is true, each page shows a notice at the top: "This is a draft. It will be reviewed before swiStories opens to the public."
- **Two blanks, to be filled before Release 1 (the engineer's call).** The name of the business that runs swiStories and the contact address are not known to this design and are not guessed. They are two constants in `packages/shared/lib/legal`, both null. While the name is null, the pages say "swiStories" where the business would be named. While the address is null, the contact line reads "A contact address will be here before swiStories opens to the public." Filling both, and the legal review, are on the roadmap under item 3 as work before Release 1.
- **No vendor is named (my call).** The repo's rule is that product copy names no vendor or model, so the notice describes each outside service by what it does. A privacy law may ask for names; that is a question for the legal review.
- The words below are the content. The builder may fix a typo and must keep the meaning. The copy guard's banned words ("user", "generate", "viewer") do not appear, and must not be added.

### Terms

1. **Who we are.** swiStories is a service for making story books for children: Bible stories and character-building stories with Christian values. These terms are the agreement between you and (the business).
2. **For grown-ups.** You must be 18 or older to sign in. Children do not sign in, and you must not make an account for a child or type facts about a child into swiStories.
3. **Your account.** You sign in with a code sent to your email or with Google. Keep your email safe: whoever can read it can sign in. You are responsible for what is done in your account.
4. **Your books.** The ideas you type and the books you make are yours. You give us permission to store them and to show them to you, and to anyone you choose to share them with, so that the service can work.
5. **You check every page.** The words, pictures, and voices are made with AI. AI can be wrong. Nothing reaches a child until you approve it, and you are responsible for what you approve and share. A Bible story shows its reference so that you can read the passage yourself.
6. **What you may not do.** Do not use swiStories to make anything unlawful, hateful, sexual, or harmful to a child, to copy someone else's work, or to get around the checks we run. We may refuse an idea, remove a book, or close an account that breaks these terms.
7. **Credits and payment.** Making a book uses credits. The number and kind of credits are shown on a button before you press it. When credits are sold, the price is shown before you pay. If a book fails to be made, the credits come back.
8. **Closing your account.** You can delete your account and your books in Settings at any time. We may close an account that breaks these terms.
9. **Changes.** If we change these terms in a way that matters, we will ask you to accept them again before you carry on.
10. **Law.** These terms follow the laws of the Republic of the Philippines.

### Privacy notice

1. **Who holds your data.** (The business), which runs swiStories. (The contact line.)
2. **Children.** swiStories is used by grown-ups. A child has no account, and we do not ask for, or keep, a child's name, age, photo, or anything a child types. The age range on a book describes the book, not a child.
3. **What we keep.** Your email address, and your name and picture if you sign in with Google. The ideas you type, your story plans, and your books with their pictures and sound. Your settings. A record that you accepted these documents, with the date and the kind of browser. A record of credits and payments. Technical logs that help us fix faults.
4. **Why.** To sign you in, to make and show your books, to keep the service safe, and to keep accounts of what was paid.
5. **Who works on it for us.** Other companies run parts of the service on our behalf and only for it: one keeps accounts and the database, one stores files, one runs the work of making a book, AI services write the words, draw the pictures, and make the voice from what you typed, one sends email, one takes payments, and one hosts the site. What you type in an idea is sent to the AI services, so do not put private facts about a real person in an idea.
6. **Where.** Some of these services run outside the Philippines.
7. **How long.** We keep your account and books until you delete them. A record of payments is kept as the law requires, with your name removed when your account is deleted.
8. **Your rights.** Under the Data Privacy Act of 2012 you may ask what we hold about you, ask us to correct it, object to its use, ask for a copy, or ask us to delete it, and you may complain to the National Privacy Commission.
9. **Delete it yourself.** Settings has "Delete my account and books". It removes your account, your books, and their files.
10. **Cookies.** We use only the cookies that keep you signed in. The sign in page may run a check that you are human. We run no advertising and no tracking.
11. **Changes.** If this notice changes in a way that matters, we will ask you to accept it again.

## 13. Env values

Added to `packages/shared/lib/env` and `.env.example`, each read on first use and none needed for lint, typecheck, test, or build:

- `SUPABASE_SECRET_KEY`, optional, server only. Unset, deleting an account is switched off (section 10).
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, optional. Unset, there is no captcha (section 8).
- `VERCEL_ENV` and `VERCEL_BRANCH_URL`, optional, set by Vercel itself; listed in the env module so `siteOrigin()` can read them, and not in `.env.example`.

`.env.example` also drops "(roadmap item 3)" from the Supabase comment and says where each new value comes from.

## 14. Left to the builder

- The route groups, file names, and component split.
- Which shadcn parts are added to `packages/ui/components`, and how each is styled with the tokens.
- How "Saved" is shown in Settings, and the loading and error states of each page (each page has one; an error offers to try again).
- The exact layout at each width, from the mock, phone first.
- How the gate test (section 15) finds pages and actions.
- The wording of small labels not given here, within the Copy rules in `AGENTS.md`.
- The context files: `apps/creator/AGENTS.md` and `packages/shared/AGENTS.md` get what this item adds, and `packages/ui/AGENTS.md` its new components.

## 15. Tests

Built test first. No test reaches Supabase: the app's tests replace the `@swistory/shared/auth/*` functions, and the service's own tests replace the Supabase client. Tests that need tables use item 2's in-process Postgres helper. What must be proved:

- **The safe return path:** each refusal in section 7, and that a good path and its query survive.
- **The proxy:** a signed out guarded visit redirects with `next`; each public address passes; a signed in visit to `/sign-in` goes on; a redirect keeps the refreshed cookies; the path header is set and a forged one overwritten.
- **With no Supabase values:** the public pages render, a guarded page goes to sign in, and the sign in screen says it is not set up.
- **The gate:** no claims goes to sign in; a missing account row is made; a foreign key refusal goes to `/auth/ended`, and any other database failure is thrown; `/auth/ended` sends a healthy account to `/books`; consent outstanding goes to `/consent` with the asked-for path; a consented account passes.
- **Every guarded page and action calls the gate.** A test in the creator app walks the pages and the server action files and fails for a file that calls neither `requireAccount` nor `getAccount` itself, apart from a short list of public ones.
- **The sign in actions:** each input refused with its code; a sent code; a wrong code; a rate limit; Google's start and each outcome of the callback.
- **The sign in form:** the two steps, the resend countdown, each message, the in-app browser hint, and that the captcha widget is absent with no key and gates the button with one.
- **Consent:** both boxes needed; one event per document and version, once; only the document whose version moved is asked again; the account's versions updated in the same transaction.
- **The header:** the balances from the account; each step state; nothing but text where a link would lead to a missing page; the Sample mode badge on mocks.
- **My books:** empty; one card per state with its badge and button; each filter; a filter that hides everything.
- **Settings:** each control writes its one field and leaves the others; a hidden section while its list is empty and shown when it is not.
- **Delete the account:** each refusal (wrong email, old sign in, no admin, a book being made, a job queued or running) removes nothing; the happy path removes each book's files, then the account, then the session; a failure midway reports and can be run again.
- **The reading pages:** the sample reads signed out; another grown-up's book and a book that is not approved are refused; the sample file route serves a sample file and refuses any other key.
- **The legal pages:** the draft notice while `LEGAL_DRAFT` is true; no banned word; the blanks render as section 12 says.
- **The landing page:** the sample card's words come from `sampleBook`; no tagline, no old disclaimer (the foundation's test for this stays).

## 16. The terminal stage

On top of the steps every item shares, and the roadmap's Terminal list for item 3:

1. **The engineer sets up the dev Supabase project:**
   - the site address and the redirect addresses (`http://localhost:3000/auth/callback`, and the preview pattern);
   - the Google provider, with its client id and secret;
   - the email code: six digits, good for 10 minutes;
   - both email templates a code can arrive through (the one for a first sign in and the one for a returning one) changed to carry the code and not a link. Subject: "Your swiStories sign in code". Body: "Your sign in code is {{ .Token }}. It works for 10 minutes. If you did not ask for it, you can ignore this email.";
   - the project's email sent through the engineer's own sender, since the built-in one allows only a few emails an hour;
   - `SUPABASE_SECRET_KEY` in `apps/creator/.env.local`.
2. A real sign in by email code, and one by Google. The consent rows read back from the dev database. Sign out. A signed out visit to `/books` and to `/settings` redirected and returned.
3. Change a version constant by hand, see only that document asked again, and change it back without committing.
4. Each setting changed and read back after a reload.
5. With a throwaway account and the sample book made into it (`makeSampleBook`): My books filled, each filter, Read. Then delete the account, and read the dev database and the dev bucket to see the rows and the files gone.
6. Every page at desktop width and at 360 wide: landing, sign in (both steps), consent, My books (empty and filled), Settings, terms, privacy, the sample, the two placeholders.
7. **The swap.** If item 4 is merged into `dev`, replace the stand-in with Read mode on `/sample` and `/books/[bookId]/read`, and read the sample from cover to end. If it is not, say so in the PR as left open.
8. The captcha stays off. If the engineer has the keys, switch it on in the dev project, see a code sent with it, and switch it off again.

## Changed in the terminal stage

By the engineer, 2026-12-25. Where a section above differs, this wins.

- `/consent/delete` is a page for somebody signed in who has not accepted the current terms: the delete panel of section 10. `deleteAccount` calls `getAccount()`, not `requireAccount()`, and "Sign in again" comes back to the page it was pressed on.
- Before the books go, deleting empties what was typed and answered from the account's `provider_calls` rows.
- Two lines about Bible versions, in Settings and in the terms, from item 5's design. Both documents are at version 2026-12-25.

## 17. Calls made by the agent

For the engineer to check while reading. Each is marked **(my call)** where it appears.

1. What the item owns is widened: the legal folder, the env module, the shared components, one book store read, the placeholder pages (section 4).
2. The proxy guards everything not listed as public (section 7).
3. No button to delete one book in this item (section 2).
4. The voice and the pictures of Jesus sections are built and hidden until items 12 and 11 give them choices, from one list file (section 10).
5. With no secret key, deleting is switched off and removes nothing (section 10).
6. Deleting is refused while a book or anything else is being made (section 10).
7. Files are removed inside the request, not by a background task (section 10).
8. The creator's Read page opens an approved book only (section 11).
9. The privacy notice names no vendor (section 12).
10. Only a foreign key refusal means the account is gone; any other database failure signs nobody out (section 7).
11. Each page calls the gate itself and hands the account to the shell (section 7).
12. With no Supabase values the app runs signed out, and the public pages still work (section 7).
13. The wordmark goes to My books, not to Create (section 9).
