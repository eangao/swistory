# Build plan

Build in this order. Each phase ends with something that can be clicked through. Demo mode comes first so the whole flow works before any API key is added.

## Phase 0: Setup
- Next.js + TypeScript project, Drizzle, Supabase dev database, Zod.
- Fonts, design tokens and base UI components from `UI-SPEC.md`.
- `CLAUDE.md` at the repo root, these docs in `docs/`.

Done when: the app runs locally and deploys to a Vercel preview.

## Phase 1: Data model and demo provider
- Tables from `ARCHITECTURE.md` section 5, with a migration.
- `StoryProviders` interface and the `demo` implementation.
- Sample book in `src/demo/`: story JSON, placeholder illustrations, sample narration with word timings, canned prompt-generator results.

Done when: a script can create the sample book in the database through the provider interface.

## Phase 2: Create screen
- Story type, idea box, Generate story prompt, editable story prompt card.
- Guided chips and Inspire me.
- Age, length and picture style tiles with the Suggested badges.
- Create my story book saves the book and goes to review.

Done when: in demo mode, a creator can go from an empty screen to the review screen.

## Phase 3: Review screen
- Page list with statuses, page editor, Rewrite words, New picture, Approve.
- Characters panel.
- Approve all and open book.

Done when: every page can be edited and approved, and the book status becomes approved.

## Phase 4: Read mode
- Full-screen reader with Back, Next, page dots and Home.
- GSAP page turn, pan and zoom, tap interaction.
- Read to me with word highlighting from word timings.
- Reduced-motion behaviour.

Done when: the sample book reads well on a tablet, with narration and highlighting in sync.

## Phase 5: Downloads
- PDF of the book.
- Cover image with the title rendered on top; cover screen with title, position and downloads.
- Pictures as PNG files and one ZIP.
- Share screen and My books.

Done when: the PDF prints cleanly and the ZIP holds one image per page.

## Phase 6: Live text generation
- `live` provider for ideas, story prompt, story and page rewrite, using the templates in `PROMPTS.md`.
- Zod parsing with one retry.
- Declined and no-matching-passage paths.

Done when: all rows in the test table in `PROMPTS.md` section 10 behave as expected.

## Phase 7: Live illustrations
- Character reference images, then page images with references, through fal.ai.
- Images saved to Supabase Storage.
- Parallel generation with per-page loading states; New picture for one page.
- Style thumbnails generated once and saved.

Done when: a ten-page book shows the same characters on every page in at least three different styles.

## Phase 8: Narration
- Choose the narration service (open decision) and implement `narratePage`.
- Cache audio and word timings per page; regenerate when the page text changes.

Done when: Read to me works on a freshly generated book.

## Phase 9: Story video
- Make video: one fal request per page, statuses by webhook or polling.
- Stitch the clips into one MP4 (open decision on where this runs).
- Progress UI, cancel, and the MP4 download.
- Thumbnail made from the cover, with "Use another page instead" and a PNG download.

Done when: a six-page book produces one continuous video with narration.

## Phase 10: Hardening
- Error states and retries on every generation step.
- Rate limits on generation actions.
- Credit balances and transactions for the two kinds of credits (picture and video), with costs shown before each action. Buying packs comes with payments, after the prototype.
- Staging and prod databases, production deploy.

## After the prototype
Accounts and saved libraries, credits and payments, Tagalog and Cebuano, a shared library, mobile apps.
