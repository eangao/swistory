# swiStories, the new direction: story books for children, in two apps

Written 2026-12-24. This is the umbrella design. It sets the direction, what stays, what goes, and the order of the projects. Each project in section 9 gets its own design and plan before it is built.

Lines marked **(my call)** were chosen by the agent and not discussed with the engineer. Everything else was decided by the engineer in the brainstorm of 2026-12-24.

## 1. Why

The engineer changed what swiStories is. It was a general tool that turns a prompt into an illustrated story. It becomes a product for children's story books of two kinds only: Bible stories and character-building stories with Christian values. He wrote the new product as eight documents and a mock of 19 screens, now in `docs/superpowers/specs/2026-12-24-story-book-mock/` (open `mock/index.html`). Those documents are source material. Where this design differs from them, this design wins (section 7 lists the differences).

He also wants swiStories built on the same tech stack as SwiVerse (`D:\Project\swiverse`), which already solved sign in, background jobs, credits, payments, storage, voices, and video joining.

## 2. What it is

Two apps on two addresses, one product.

| | creator.swistories.com | swistories.com |
|---|---|---|
| For | Parents, teachers, children's ministry leaders | Children, with a grown-up nearby |
| Does | Turn an idea into a checked story book, and a story video | Read a story or watch its video |
| Sells | Credits to make things (picture credits, video credits) | One family membership |
| Free part | The first book | A free shelf, and a family's own books |

How a book is made (creator): the adult picks Bible story or character-building story and types a short idea. The app writes a story plan the adult can edit. From the plan it writes the pages, draws the characters once, then draws each page with the same characters. The adult checks and approves every page and the cover. Only then can a child read it.

Where a child reads and watches (swistories.com): each story has two buttons, Read and Watch. Read is the animated Read mode with a read-aloud voice that lights up each word. Watch plays the story video.

## 3. Decided by the engineer

- **Stay in this repo.** Rebuild swiStories here on SwiVerse's stack and copy the proven parts across. Not a fork of SwiVerse, and not a feature inside SwiVerse.
- **Two apps.** The creator at creator.swistories.com (not `app.swistories.com`), the children's site on the main domain. The children's site links to the creator so parents can make their own.
- **The name stays swiStories. The look is the mock's:** its deep blue and yellow, its rounded fonts (Baloo 2 for headings, Nunito for body), its radii. They become the values of the `--swi-*` tokens.
- **Each app has its own sign in and its own payment, and each has a free part.**
- **A parent's own books are read on swistories.com**, on an "Our books" shelf, free.
- **Creators can publish books and videos to the public library on swistories.com.** The creator marks a book Free or Members.
- **One family membership** opens every Members book. Creators earn a share by how much their books are read. A Members book shows its cover and first pages as a free sample. There is no price per book.
- **Build order:** the creator with the Our books shelf and the private link, then swiStories' own library with a free shelf, then creators publishing free books with review, then membership and creator earnings.

## 4. Goals, non-goals, anti-goals

**Goals**

- An adult goes from a one-line idea to an approved book without touching a setting they do not understand.
- Bible stories stay true to the passage and always carry their reference. A character-building story is never shown as a Bible story.
- A child reads and watches on swistories.com with no account and gives no data.
- With no provider keys, the whole flow runs on a built-in sample book.

**Non-goals**

- Stories outside the two kinds. The old genres, the K, T, M ratings, bring your own keys, and the subscription tiers by pages a month are dropped.
- Child accounts, child profiles, or anything a child types.
- A price per book set by the creator.
- Mobile apps.
- Languages other than English in the first release; the code keeps strings and prompts ready for Tagalog and Cebuano.

**Anti-goals** (a failure even if it works)

- A child sees a page, picture, or video no adult approved.
- A child reaches a checkout, a Buy button, or the creator.
- A paywall in the middle of a story. A lock shows on the shelf, before the story starts.
- Ads, tracking, or endless autoplay on swistories.com.
- A Bible verse shown with wrong words.
- A button that spends credits without saying how many and which kind.

## 5. Approaches

Three ways to get onto SwiVerse's stack were laid out:

1. **Rebuild in this repo, copying the proven parts from SwiVerse (picked by the engineer).** A small, clean schema made for books. The cost: a fix in one repo is copied to the other by hand.
2. **Fork SwiVerse and strip out the video product.** Fastest start, but it brings 147 migrations, about 40 tables, admin, partners, and referrals, and the first weeks go to deleting.
3. **Build story books inside SwiVerse.** Shared accounts and credits, but it mixes a business video tool with a children's Christian product and puts SwiVerse's version 1 at risk.

Layout **(my call)**: keep this repo's workspaces. The engineer chose two apps after picking approach 1, and the repo was laid out for that. SwiVerse is a single app, so its code is copied into the matching workspace, not as one `src/` tree.

- `apps/creator`: creator.swistories.com, and the Trigger.dev tasks.
- `apps/reader`: swistories.com.
- `packages/shared`: the database schema and client, sign in helpers, storage, payments, the credit ledger.
- `packages/story-engine`: the job stages, the provider boundary with its mock adapters, the prompts, the Bible lookup.
- `packages/ui`: the tokens, the shared components, and Read mode (one component, used by the creator's preview and by swistories.com).
- `packages/config`: TypeScript, ESLint, and Tailwind presets.
- `packages/ads`, `packages/content-review`: stay empty. `apps/kids` and `packages/ui-kids` were removed with the foundation (the engineer's call, 2026-12-24): there is no separate children's app.

## 6. Stack

The engineer asked for SwiVerse's stack. Versions follow SwiVerse's `package.json` at the time each part is copied. The repo keeps its own TypeScript 6 and its strict flags **(my call)**.

| Part | Was | Becomes |
|---|---|---|
| Sign in | Clerk | Supabase Auth through `@supabase/ssr`: email code or Google, with consent to terms and privacy |
| Background jobs | Upstash QStash and Redis | Trigger.dev v4, with ffmpeg on the worker |
| Pictures | Imagen 3 on Vertex | fal, behind the provider boundary |
| Voice | none | The voice provider SwiVerse uses through fal, with word timings |
| Video | none | fal, behind the provider boundary (section 9, project 10) |
| Components | Radix | shadcn `base-nova` on `@base-ui/react`, Tailwind v4 |
| Tests and lint | echo placeholders | Vitest, ESLint, GitHub Actions `ci` |
| Email | none | Resend with react-email |
| Animation | none | GSAP, in Read mode only |
| Story words | Anthropic SDK | Anthropic SDK (kept) |
| Database, storage, payments | Drizzle on Supabase Postgres, Cloudflare R2, PayMongo | The same |
| Layout, language | Turborepo, npm workspaces, TypeScript strict, Node | The same, on Node 24 |

Taken from SwiVerse as working code, adapted: the sign in and consent flow, the provider registry (`PROVIDER_<CAPABILITY>=<provider>:<model>`, a mock adapter when unset; this is the documents' "demo mode"), the job runner with stages, retries, and live progress, the credit ledger with refunds, PayMongo checkout and its webhook, the R2 client, the free tier's monthly spending cap, the content screen, and CI.

Accounts and hosting **(my calls)**:

- swiStories gets its own Supabase projects (dev and prod), Trigger.dev project, R2 buckets, fal key, Resend key, and PayMongo keys. Nothing is shared with SwiVerse, so the two sets of accounts never mix. The engineer creates them; project 1 is built and tested on the mock adapters and needs none of them except a dev database.
- Hosting is Vercel, as SwiVerse: one Vercel project per app from this one repo. The creator's project and the creator.swistories.com address are set up in project 2; the reader's in project 10.
- Until project 9 (the ledger and the monthly cap) is live, real provider keys are set only on the engineer's machine and in Trigger.dev's dev environment. Every deployment runs on the mock adapters. So projects 5 to 8 can spend real money only in the engineer's own hands.

The model names in the source documents (`google/nano-banana-2.1`, Muse Video 2) are not checked. Each provider project checks fal's model page before it picks one. No vendor or model name appears in product copy **(my call, SwiVerse's rule)**.

## 7. Where this design differs from the source documents

Corrections to errors:

1. **Bible verses come from a lookup, never from the model.** The model returns a reference; the app reads the words from a bundled public-domain Bible (World English Bible, King James Version). The same lookup proves a passage exists and gives the model the real text to retell.
2. **A faithfulness check.** A second pass compares a Bible story with its passage and lists anything added. The adult sees the list at review.
3. **Making a book is a background job**, not a server action, so "You can leave this page" is true.
4. **Tap targets.** The model cannot know where an object lands in a picture. Project 3 picks how (a vision call to find it, or the whole picture is tappable).
5. **No live keys on a public address without sign in.** Sign in is built before any real provider.
6. **Video clips are silent.** The read-aloud voice and the on-screen words are added when the clips are joined, so the voice is the same in Read and Watch and the words can be switched on or off.
7. **Narration is stored per voice** and made again when a page's words change.
8. **Both kinds of story end with Talk about it questions.**
9. **A book has making and failed states; a page has its own picture state.**
10. **Editing an approved page unapproves it**, and the book leaves every shelf until it is approved again **(my call)**.
11. **The sample book's narration is a recorded file with timings**, not the browser's speech.

Changes from looking at the mock:

- "Story plan" everywhere, not "story prompt". The button reads "Write my story plan". This also keeps the repo's rule against "generate" in copy.
- Every button that spends credits names the amount and the kind, including "Create my story book", "New picture", and "Rewrite words" if it is charged.
- The header shows both balances and the same menu on every creator screen.
- Create, Review, and Share get phone layouts; most parents will be on a phone.
- My books is one page, not repeated under Share.
- A picture safety check runs on every picture before the adult sees it **(my call; the October ruling, kept)**.
- Every provider call is logged with its cost, so credit prices can be set from real numbers.
- "Add a character" and "Remove" on the character screen are left out of the first release **(my call)**: they change the story, not only the pictures.

## 8. Rules both apps keep

- **Approval.** swistories.com shows a book only when every page and the cover are approved, and a video only when the adult approved it.
- **One account, two sign in pages (the engineer's yes, 2026-12-24).** Both apps use the same Supabase Auth project, so a parent's books follow them. Each address keeps its own session: signing in on swistories.com does not sign the device in to the creator. That is what lets a parent leave a child's tablet signed in.
- **Only grown-ups sign in.** The free shelf needs no sign in.
- **A grown-up gate on swistories.com** stands in front of sign in, membership, payment, and the link to the creator.
- **Who can see a book:** only me, anyone with the private link, or the public library (Free or Members). The private link can be switched off. A book enters the public library only after swiStories reviews it.
- **Two products, one payment system (my call).** Picture credits and video credits on the creator, never converted into each other; the membership on swistories.com. One PayMongo account and one orders table.
- **Reading and watching your own books is free.**
- **Depictions.** God the Father is never drawn **(my call)**. How Jesus is drawn is a setting, as in the mock.

## 9. The projects, in order

Each gets its own brainstorm, design, and plan. Release 1 is projects 1 to 10 **(my call)**: a parent makes a book and their child reads it on swistories.com.

The build order, the split into items that cloud sessions can build side by side, and the status of each now live in `docs/superpowers/roadmap.md` (the engineer's request, 2026-12-24). The roadmap's item numbers differ from the project numbers below, because it splits some projects so they can run in parallel. The list below stays as the plain reading of what is built.

1. **Foundation.** Move the repo to the stack in section 6: remove Clerk, Upstash, and Vertex; add Supabase Auth, Trigger.dev, the provider registry with mocks, shadcn, the mock's tokens, Vitest, ESLint, and CI. Rewrite `AGENTS.md` and the nested context files. Move the old `docs/scope/` and `docs/specs/` to `docs/archive/`. The old Phase 1 code (the routes, the pipeline stubs, the Clerk, QStash, and Imagen files, bring your own keys) is deleted, not ported **(my call)**: it is stubs that throw, tied to what is dropped. Project 1 ends with an empty shell that builds, lints, and tests green. The old schema files under `packages/shared/lib/db/` are left in place and rewritten by project 3, because the repo's settings stop an agent from deleting them; no migration was ever made from them. The hook that once blocked `eslint.config.*` is gone from this machine (noted 2026-10-22 in the old scope), so real lint is not blocked; if it is back, stop and tell the engineer. `apps/reader` stays without a manifest until project 10.
2. **Sign in and the creator shell.** Sign in, consent, terms and privacy, the header, My books, Settings.
3. **Idea to book, on the sample book.** Create, the story plan, the making screen, Review, Cover, Characters, all on mock providers. New schema and first migration.
4. **Read mode.** The shared component: page turn, gentle movement, tap, Read to me with word highlight, reduced motion, phone and tablet.
5. **Real words.** The story plan, the story, rewrite, the Bible lookup, the faithfulness check, declines, the no matching passage path.
6. **Real pictures.** Character references, page pictures, the cover with the title drawn by the app, the picture safety check, cost logging.
7. **Read-aloud voice** with word timings.
8. **Downloads.** The PDF of the whole book, the cover, and each picture by itself (no ZIP, the engineer's call, 2026-12-25).
9. **Picture credits and payment.** The ledger, the free first book under a monthly cap, PayMongo, the Credits page.
10. **swistories.com, first version.** Our books, linking a child's device, the private link, the grown-up gate, Read.
11. **Story video and Watch.** Video credits. The first version joins the book's own pictures with slow movement and the read-aloud voice **(my call)**; generated video comes after, as a dearer choice, because it is the costliest and least predictable part.
12. **swiStories' own library** with a free shelf.
13. **Creators publish free books**, with the review queue, reports, takedown, and a page per creator.
14. **Membership and creator earnings.**

## 10. Locked decisions this replaces

These are in `AGENTS.md` as non-negotiables. The engineer's new direction overrides them; he ports the change to the Cowork decision log.

| Decision | What changes |
|---|---|
| 2026-04-17.04 (kids gate) | swistories.com is a site for children. It ships on these terms: only adults sign in, a child gives no data, every page is approved by an adult. Child accounts and profiles, and `apps/kids`, stay blocked. **The engineer confirms this in writing before project 10 starts**, with a privacy notice written for parents. |
| 2026-05-10.04 (scope is the creator tool only) | The reader app is in scope. |
| 2026-05-10.04b (PayMongo) | Kept: test mode until the release checks pass. |
| 04a (`regeneration_count`), 04c (review K only) | Gone with the old schema and the ratings. Every picture is checked. |
| Theme: `--swi-*` values, Inter | The mock's colours and fonts become the token values. Still no hex outside the token file, and still no SwiVerse colours. |
| "No Clerk imports outside auth", "Supabase client only for Realtime" | Replaced in project 1 by SwiVerse's rules for Supabase Auth. Drizzle stays the only way to query. |

Kept as they are: branch from `dev`, the engineer decides every merge, `CHANGELOG.md`, the superpowers flow, no emojis, no Taglish, the banned words in copy, and no prices or business numbers in this public repo.

## 11. Left open, each for its own project

- The Bible books covered: whether the books in Catholic Bibles are included, and a Catholic translation (project 5).
- The default for pictures of Jesus (project 6).
- Age bands (3 to 5, 6 to 8, 9 to 12) and lengths (6, 10, 14 pages) are first guesses (project 3).
- Print size and picture resolution for the PDF (project 8).
- All prices, pack sizes, the free allowance, the membership price, and the creator share. The engineer brainstorms them after everything is built (his call, 2026-12-24); until then they are placeholder rows in a prices table, and they stay out of this repo.
- How a creator is paid: credits first, cash later is the working idea (project 14).
- Whether the tagline "Imagine it. It's real." and the old footer disclaimer stay (project 2).

## 12. Left to the builder

The file layout inside each workspace, which SwiVerse files are copied and how they are renamed, the exact tables, and the order of work inside a project. Each project's own design settles these.
