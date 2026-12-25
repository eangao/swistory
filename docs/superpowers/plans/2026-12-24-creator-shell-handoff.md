# Sign in and the creator shell: handoff to the terminal session

Written 2026-12-25 by the cloud session that built roadmap item 3 on `feat/creator-shell`. No PR is open.

Design: `docs/superpowers/specs/2026-12-24-creator-shell-design.md`. Plan: `docs/superpowers/plans/2026-12-24-creator-shell.md`.

The design could be built as written. It was built with subagents, a fresh one for each task and a review after each, then one review of the whole branch.

## What was built

- **The sign in service** (`packages/shared/lib/auth`): who is signed in, email code, Google, renewing and ending the sign in, removing a sign in record.
- **Consent** (`packages/shared/lib/legal`): a version for each document, what is still to accept, and the record of it.
- **The proxy and the gate** (`apps/creator/src/proxy.ts`, `apps/creator/src/server/gate.ts`): everything not on the public list needs a sign in, and each page and action checks again by itself. A test fails when one does not.
- **The screens**: landing, sign in (both steps), consent, the terms, the privacy notice, the header, My books, Settings with deleting the account, the sample, the reader for an approved book, a placeholder each for `/create` and `/books/[bookId]`, the error and not found pages.
- **The shared parts** (`packages/ui/components`): input, field, checkbox, switch, select, badge, card, menu, alert.
- **One read in the book store** (`packages/story-engine/store/cards.ts`): what a My books card needs.

**Files outside the item's own folders:** `packages/ui/components/button.tsx` (one class, so that keyboard focus shows), `packages/shared/package.json` and `packages/story-engine/store` (as the design's section 4 allows), `package-lock.json`.

**Left out, as the design says:** deleting one book, buying credits, the voice and Jesus choices (built and hidden until items 12 and 11 fill `apps/creator/src/lib/setting-choices.ts`), Read mode itself.

**Migration:** none. The schema is unchanged.

## New env names

- `SUPABASE_SECRET_KEY`: server only. Unset, deleting an account is switched off.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: unset, there is no captcha.
- `VERCEL_ENV` and `VERCEL_BRANCH_URL`: set by Vercel itself.

## The terminal stage, 2026-12-25

Decided by the engineer:

1. **Leftover files:** the log is enough for Release 1.
2. **Ideas kept after deleting:** deleting an account empties `request`, `response`, and `error_message` on its `provider_calls` rows. The cost stays.
3. **Refusing new terms:** `/consent/delete` deletes the account without accepting them.
4. **The name:** swiStories, at swistories.com. Email comes from `noreply@swistories.com`.

Seen on the dev project: sign in by Google and by email code (a wrong code too), consent with its rows, one changed version asked again alone, each setting, My books empty and filled with its filters, Read, another account's book refused, sign out, and an account deleted with its rows and 30 files gone.

Not seen: items 8 (screen reader; focus and the field's description were checked), 9 (two browsers), 10 (over an hour signed in), 11 (Preview), and 13 (the captcha). Item 12, the swap, waits for item 4.

A provider call still running while its account is deleted can write its answer afterwards. Item 6 could refuse new calls for an account being deleted.

## Decide first

1. **Leftover files.** When a file of a deleted book cannot be removed in three tries, the grown-up is told to try again. The second press deletes the account, but that file stays: its row is gone, and only the log names it. `deleteBook` is item 2's, so this session did not change it. Is the log enough for Release 1?
2. **Ideas kept after deleting an account.** Item 2's handoff left this open: `provider_calls` rows stay, and a row's `request` can hold the idea the grown-up typed. This item did not change it. The privacy notice should match what you decide.
3. **Refusing new terms.** Deleting an account needs the current terms accepted first (the design's step 1). Somebody who refuses new terms can only sign out.

## Every call the session made itself

All are **(my call)**.

From the plan:

1. `listBookCards` is a new read that adds the age band; `listBooks` is unchanged.
2. The proxy lets a post with Next's `next-action` header through, and the action's own gate answers. Any other signed out post is redirected with 303.
3. The proxy sends a signed in visit away from `/sign-in` only for GET and HEAD.
4. The gate sends a visit with nobody signed in to `/sign-in?next=<path>`, not to a bare `/sign-in`.
5. `/consent` shows only the boxes still outstanding. Section 8 says two boxes and section 2 says only the changed document is asked again; section 2 won. With one box the message is "Tick the box to continue."
6. The select is the browser's own `<select>`.
7. `mock:fail`, `mock:refuse`, and `mock:slow` count as mocks for the "Sample mode" badge.
8. The sample files are cached for a week, since their names stay the same when a picture changes.
9. Loading states are on the signed in pages only. One error page with a retry covers the app.
10. When a book's files cannot all be removed, the log names what is left.
11. `supabase-server.ts` and `supabase-browser.ts` stay as they are.
12. A card's cover is the art without the drawn title, because the title stands under it.
13. The plan was not sent to you for approval, since you were away.

Sign in and consent:

14. An error while renewing the sign in counts as signed out and is logged. An error while reading who is signed in reaches the error page, except on the landing page, which shows its signed out bar.
15. A sign in record that is already gone counts as deleted.
16. Making the account's row throws an error with only the database code in it, because the full message quotes the email address.
17. The gate check reads the code itself: the call must be awaited in the page, route method, or action, and an inline `"use server"` fails.
18. The consent page's heading is "Before you carry on".
19. Once the contact address is filled in, the line reads "Write to us at <address>."
20. The "Resend code" hold starts again only after a send that worked. The button reads "Resend code (59s)".
21. "Link copied." and "We could not copy the link. Copy it from the address bar."
22. Google and "or" stay on the screen during the code step.
23. The "We sent a 6 digit code" line sits under the Code label, tied to the field for a screen reader.
24. When Google cannot start, the way back (`next`) is kept, as the callback keeps it.
25. When the captcha's script does not load, the captcha message is shown. The design has no line for this.
26. The captcha is the compact one when its box is under 300px.
27. Consent sends the versions the page showed. If one changed in between, nothing is saved: "This document has just changed. Please read it again.", and its box is unticked.
28. When the connection drops during the code check, the form stays: "We could not check the code. Try again."
29. The code field takes digits only, so a pasted space does no harm.

The header and the reading pages:

30. On a phone the "Sample mode" badge has its own row. Beside the name, as section 9 has it, the row does not fit 360.
31. The My books and Settings links are in the bar from the `md` width; under it, and inside a book, they are in the menu.
32. The steps have a row of their own under the `lg` width.
33. The stand-in says "A Bible story" with its reference, or "A character-building story". The last page says "This story is from the Bible" with its reference, or "Closing verse" with its reference.
34. Addresses of a book's files last one hour.
35. The placeholders are headed "Make a new story" and "Your book".
36. A signed out visit to an address that does not exist goes to sign in, so only a signed in visit sees the not found page.

My books, Settings, and deleting:

37. With no books, the filters and the header's button are hidden. A filter with nothing in it says "No books match this choice."
38. A failed setting goes back to what was saved, and **Try again** sends every failed change of that section.
39. Words the design does not give: "We could not save that.", "Delete your account and books?", "You cannot get them back.", "Type your email to confirm", "Keep my account", "Deleting everything. Keep this page open.", "We could not sign you out. Try again."
40. Removing a file is tried three times.
41. Books and jobs are looked at again right before the sign in record is deleted. A book or a job started in the moment after that is still missed. Item 6 could refuse new jobs for an account being deleted.
42. `button.tsx` got the class that makes its focus outline show.

## Checks

Run on Node 24 in the cloud session, on the final code, with no env values:

- `npm run lint`, `typecheck`, `test` (1019 tests), `db:check`, and `build`: all pass.
- The built app, started with no env values, in Chromium at 1280 and at 360 wide: landing, sign in with its messages, terms, privacy, and the sample. Nothing overflows sideways, every picture loads, no console error. `/books?show=bible`, `/settings`, `/create`, `/consent`, and a book's Read page each go to sign in and keep the way back.
- Sign in, both steps, against a small stand-in auth server on the same machine: a code sent, a wrong code, going back, a pasted code with spaces, and the connection cut on each step. The form and the code stay, and focus lands in the field.
- My books, Settings, and the header, in temporary pages with made-up data, at 360 and 1280 wide. The pages were removed.
- A reviewer read each task, and one read the whole branch. What they found that mattered was fixed with a test: focus rings that did not show, focus lost between the sign in steps, a header that wrapped at 360, files left behind on a passing failure, a lost connection that threw away the sign in form, and consent recorded for a version not shown.

## Terminal list

The design's section 16 has the full words for the Supabase set up.

1. The engineer sets up the dev Supabase project: the site address and the redirect addresses, Google, a six digit code good for 10 minutes, both email templates carrying the code, the engineer's own email sender, and `SUPABASE_SECRET_KEY` in `apps/creator/.env.local`.
2. A real sign in by email code and one by Google. Check that a right code goes on to consent and then to the page asked for. Read the consent rows back. Sign out from the menu. A signed out visit to `/books` and to `/settings` is redirected and comes back after sign in.
3. On consent, press each document's name: it opens in a new tab and does not tick the box.
4. Change a version constant by hand, see only that document asked again, and change it back without committing.
5. Change each setting, reload, and read it back. Change two quickly. (The lock on the account's row was tested on a database that runs one transaction at a time.)
6. Make the sample book into a throwaway account (`makeSampleBook`; the script is in item 2's handoff). Look at My books filled, each filter, and Read. Delete the account, then read the dev database and the dev bucket: the rows and the files are gone.
7. Every page at desktop width and at 360 wide, signed in: consent, My books empty and filled, Settings and its delete panel, the header with its menu, the two placeholders. The public pages were looked at here; look again quickly.
8. A keyboard and a screen reader through sign in: the code step says where the code went, a resend is announced, and focus is not lost.
9. Delete the account in one browser while a second is signed in, then open `/books` in the second: it goes to sign in and says the account could not be loaded.
10. Stay signed in for over an hour, then try to delete: it must ask to sign in again. This relies on a renewal not counting as a new sign in, which could not be checked here.
11. `NEXT_PUBLIC_SITE_URL` must be set on Preview deployments too, next to the two Supabase values. Without it every send fails, and only the log says why.
12. The swap: if item 4 is in `dev`, replace `apps/creator/src/components/book-reader.tsx` with Read mode on `/sample` and `/books/[bookId]/read`. If not, say so in the PR.
13. The captcha stays off. With keys, switch it on in dev, see a code sent, look at the box at 360, and switch it off.

## What the session could not see

- Real Supabase, Google, the captcha, the dev database, or R2.
- Any signed in page with a real sign in. My books, Settings, and the header were looked at with made-up data in temporary pages.
- The app on a deployment.

## Left as they are, small

Each was found in review and judged fine to leave:

- The log's email pattern leaves the part before an apostrophe of a rare address.
- `log-failure.ts` and `recent.ts` do not start with `import "server-only"`. They hold no secret.
- `consent.test.ts` compares two clock readings and could fail if both fall in the same millisecond. The consent row's time and the account's time come from two clocks, moments apart.
- No test covers a book deleted between the two reads of `listBookCards`.
- The gate check proves that a page or action awaits the gate, not that it does so first. Every one was read by hand. A route file's exemption covers all its methods; each exempt one has only a GET.
- A save that fails with no error code logs only "unknown".
- A comment in `apps/creator/src/testing/entry-points.ts` promises a file naming rule that the check does not enforce.
- A failed Google sign in is told above the card, not beside the button.
- With the captcha on, "Checking your browser" is announced again on the code step, and a script that loads but does nothing leaves the form waiting.
- "Use a different email" can be pressed while a code is being checked. A wrong code is then not mentioned.
- `apps/creator/src/app/page.test.tsx` clears its env stubs inside the test.
- Removing a file has no time limit of its own.
- No test sends a redirect through "Sign in again".
- A sign in or consent page left open across a new deployment may say "Try again" on every press until it is reloaded (read from the code, not seen). Next's `unstable_isUnrecognizedActionError` would tell this case apart.
- While keyboard focus is on the held "Resend code" button, the arrow keys do not scroll the page. Tab still moves on.

## For later items

- **Item 4:** `/sample` and the Read page render one component, `BookReader({ book, settings, backHref })`. The swap is that one component.
- **Items 8 and 9:** replace the placeholder pages; pass `step` to `CreatorShell` for the four steps. Await `requireAccount()` in every page and action, or the gate check fails.
- **Item 9:** a book whose pages are all approved but not its cover reads "0 of 10 to check" on its card, as the design's table gives it.
- **Items 11 and 12:** add lines to `apps/creator/src/lib/setting-choices.ts` and the section appears.
- **Item 14:** consent and sign in are in `packages/shared` for the reader to share.
- **Item 15 or the engineer:** the terms and the privacy notice are drafts. Fill the business name and the contact address in `packages/shared/lib/legal/versions.ts` and have both reviewed. Changing the words needs a new version there.
- **`turbo.json`** does not list `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `SUPABASE_SECRET_KEY`, or item 2's names in `globalEnv`. No item owns that file, so it was left.
- With no R2 values, the cover of a book that is not the sample has no address a browser can open, and shows as a broken picture.
