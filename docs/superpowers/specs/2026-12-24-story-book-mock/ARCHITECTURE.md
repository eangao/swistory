# Architecture

## 1. Stack

| Layer | Choice |
|---|---|
| App | Next.js (App Router), TypeScript |
| Database | Supabase PostgreSQL with Drizzle ORM |
| File storage | Supabase Storage (illustrations, reference images, audio, video, PDFs) |
| Validation | Zod for every AI response and every server action input |
| Animation | GSAP in Read mode only |
| Story text | An LLM through a provider interface (Claude API by default) |
| Illustrations | Nano Banana 2.1 on fal.ai: `google/nano-banana-2.1` for text-to-image, `google/nano-banana-2.1/edit` when reference images are passed |
| Video | Muse Video 2 on fal.ai. Look up the exact endpoint ID and input schema on fal's model page before coding; do not guess it |
| Hosting | Vercel |

## 2. Environments

- Three databases: dev, staging, prod.
- Local development and Vercel preview deployments use the dev database.
- The Supabase GitHub integration is set up on prod only.
- No develop branch; work on feature branches and merge to main.

Environment variables:

```
DATABASE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
LLM_API_KEY=
LLM_MODEL=
FAL_KEY=
TTS_API_KEY=
DEMO_MODE=            # "true" forces demo mode even when keys exist
```

Demo mode is on automatically when `LLM_API_KEY` or `FAL_KEY` is missing.

## 3. Provider interface

Every AI call goes through one interface, with two implementations: `live` and `demo`. UI and server actions never call an AI SDK directly.

```ts
export interface StoryProviders {
  // Prompt generator
  suggestIdeas(input: { storyType: StoryType; ageBand: AgeBand }): Promise<string[]>;
  writeIdeaFromChips(input: GuidedChips): Promise<string>;
  generateStoryPrompt(input: {
    storyType: StoryType; idea: string; ageBand: AgeBand; pageCount: number;
  }): Promise<StoryPromptResult>;          // prompt text, scripture ref, suggested styles

  // Story
  generateStory(input: { storyPrompt: string; storyType: StoryType;
    ageBand: AgeBand; pageCount: number }): Promise<Story>;
  rewritePageText(input: { book: BookContext; pageNumber: number }): Promise<string>;

  // Images
  generateCharacterReference(input: { character: Character; style: PictureStyle }): Promise<ImageRef>;
  generatePageImage(input: { illustrationPrompt: string; style: PictureStyle;
    references: ImageRef[] }): Promise<ImageRef>;

  // Narration
  narratePage(input: { text: string }): Promise<Narration>;   // audio URL + word timings

  // Video
  startSceneVideo(input: { image: ImageRef; text: string }): Promise<{ jobId: string }>;
  getSceneVideo(jobId: string): Promise<SceneVideoStatus>;
}
```

The demo implementation returns the built-in sample book from `src/demo/` with short artificial delays, so loading states can be seen.

## 4. Generation pipeline

```
idea ──► generateStoryPrompt ──► (creator edits) ──► generateStory (JSON, Zod)
                                                          │
                              ┌───────────────────────────┤
                              ▼                           ▼
              generateCharacterReference        pages[] with text and
              (one per main character)          illustrationPrompt
                              │                           │
                              └────────► generatePageImage (per page, with references)
                                                          │
                                           creator reviews and approves
                                                          │
                          ┌───────────────┬───────────────┼────────────────┐
                          ▼               ▼               ▼                ▼
                     narratePage        PDF            image ZIP     scene videos ► stitch
```

Rules:

- **Structured output only.** The story comes back as JSON and is parsed with Zod. On a parse failure, retry once with the validation error included, then show an error.
- **Character consistency.** Generate one reference image per main character in the chosen style first. Pass those references with every page prompt. Nano Banana 2.1 on fal accepts up to 14 reference images per request, so keep to the main characters. "New picture" regenerates one page with the same references.
- **Images run in parallel** with a small concurrency limit (3 at a time), and each page shows its own loading state.
- **Video is a background job.** One fal queue request per page; store each request ID; update status by webhook or polling. Clips are 4 to 30 seconds each, so the full video is built scene by scene.
- **Stitching.** Open decision: join the clips with ffmpeg in a worker or container, or with a hosted ffmpeg utility. A plain Vercel serverless function is a poor fit for long ffmpeg jobs.
- **Narration.** Read mode needs word timings for highlighting. Open decision on the service; pick one that returns per-word timestamps. In demo mode use the browser's speech synthesis and its word boundary events.
- **Cover with title.** The cover art comes from the image model with no lettering. Render the title and reference over it on the server (for example with `satori` and `sharp`, using the app fonts) and save the result as `cover_image_path`. Re-render when the title, position or art changes. Keep the art without the title too, at page 0.
- **Video thumbnail.** After a video is stitched, crop the cover art (or the chosen page) to the video shape, render the title and a play mark over it the same way, and save it as `thumbnail_path`. It costs no extra credits.
- **PDF.** Generate from the approved pages on the server (for example with `@react-pdf/renderer`), at a print size such as 8 x 8 inches, one page per spread: picture above, words below.

## 5. Data model

```
books
  id uuid pk
  owner_id uuid null              -- null in the prototype (no auth)
  title text
  story_type text                 -- 'bible' | 'character'
  scripture_ref text null         -- bible stories
  value text null                 -- character-building stories
  closing_verse text null
  discussion_questions jsonb null
  age_band text                   -- '3-5' | '6-8' | '9-12'
  page_count int
  style_id text
  raw_idea text
  cover_title_position text       -- 'top' | 'bottom'
  cover_show_reference boolean default true
  cover_image_path text null      -- cover art with the title composited on top
  story_prompt text
  status text                     -- 'draft' | 'in_review' | 'approved'
  language text default 'en'
  created_at, updated_at

characters
  id uuid pk
  book_id fk
  name text
  description text                -- fixed visual description
  reference_image_path text null

pages
  id uuid pk
  book_id fk
  page_number int                 -- 0 = cover
  text text
  illustration_prompt text
  image_path text null
  narration_audio_path text null
  word_timings jsonb null         -- [{ word, start, end }]
  tap_target jsonb null           -- { label, x, y } for the tap interaction
  approved boolean default false

video_jobs
  id uuid pk
  book_id fk
  status text                     -- 'queued' | 'running' | 'stitching' | 'done' | 'failed' | 'cancelled'
  video_path text null
  thumbnail_path text null        -- PNG, made from the cover or a chosen page
  thumbnail_page_id uuid null
  aspect text                     -- 'wide' | 'tall' | 'square'
  created_at, updated_at

video_scenes
  id uuid pk
  video_job_id fk
  page_id fk
  provider_request_id text null
  status text                     -- 'waiting' | 'making' | 'ready' | 'failed'
  clip_path text null
```

```
credit_balances
  owner_id uuid pk
  picture_credits int default 0
  video_credits int default 0

credit_transactions
  id uuid pk
  owner_id uuid
  kind text                       -- 'picture' | 'video'
  amount int                      -- negative for spending, positive for a purchase
  reason text                     -- 'book' | 'new_picture' | 'character_look' | 'video_scene' | 'purchase' ...
  book_id uuid null
  created_at
```

The two kinds of credits are never converted into each other. Check and deduct the balance in the same database transaction that starts the job, and refund a scene or picture that fails.

## 6. Folder structure

```
src/
  app/
    (create)/page.tsx             -- create a story
    books/[id]/review/page.tsx
    books/[id]/read/page.tsx      -- Read mode, no app chrome
    books/[id]/share/page.tsx
    books/page.tsx                -- My books
    api/webhooks/fal/route.ts
  components/
    create/  review/  read/  share/  ui/
  server/
    actions/                      -- server actions, Zod-validated
    db/schema.ts  db/index.ts
    providers/
      index.ts                    -- picks live or demo
      types.ts                    -- StoryProviders
      live/  demo/
    pdf/  video/
  config/
    styles.ts                     -- picture styles
    age-bands.ts
  prompts/                        -- templates from PROMPTS.md
  demo/                           -- sample book: story.json, images, narration
  lib/
docs/                             -- these files
```

## 7. Read mode notes

- A client component with one GSAP timeline per page; kill the timeline on page change.
- Motion: page-turn transition, slow pan and zoom on the illustration, word highlight driven by `word_timings`, one tap interaction per page (a small bounce and a sound).
- The illustrations are flat images, so there is no character animation.
- When `prefers-reduced-motion` is set, skip the pan, zoom and page-turn animation and keep the word highlight.
- Touch targets at least 72 px in Read mode.

## 8. Security

- All provider keys stay on the server.
- Storage buckets are private; pages use signed URLs.
- Validate the fal webhook signature.
- Rate-limit generation actions per session, since each one costs money.
