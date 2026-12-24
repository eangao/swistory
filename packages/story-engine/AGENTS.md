# @swistory/story-engine

## Overview

Orchestration layer that turns a creator prompt into a finished illustrated story. It composes the three AI providers from `@swistory/shared` (StoryBrain, ImageGenerator, ContentReviewer) into a pipeline with two steps: build the draft (Phase 1G) and illustrate it (Phase 1H). Phase 1 ships the interface and signatures; every function body still throws `not implemented`.

## Stack

TypeScript library, `"type": "module"`, exported as source through `package.json` `exports`. Depends only on `@swistory/shared`. Extends `@swistory/config-typescript/library.json`.

## Key files

| File | Owns |
|---|---|
| `src/pipeline.ts` | `StoryEnginePipeline` interface, `StoryEngineDeps`, and `createPipeline(deps)` |
| `src/generate-story-draft.ts` | Prompt assembly, `StoryBrain.generateStory`, persistence to `stories`, `story_pages`, `story_characters`, cost logging |
| `src/generate-illustrations.ts` | Character refs (3 per character), per page images in parallel batches of 5 to 10, Vision review (K only), R2 upload |
| `src/generate-cover.ts` | Cover art in the same style and character refs, persisted to `stories.cover_image_url` |

## Commands

```bash
npm run typecheck --workspace @swistory/story-engine
```

## Conventions

- Providers come in through `StoryEngineDeps`; this package never constructs a provider or imports a vendor SDK.
- Import shared types and interfaces through `@swistory/shared/ai/*` and `@swistory/shared/types/*` subpaths.
- Each step returns `{ pageCount, totalCostUsd }` or a `StoryDraft` so the caller can set `stories.generation_cost` and check the $0.80 ceiling.

## Gotchas

- Vision review runs only when `requiresVisionReview(targetRating)` is true. Calling the reviewer for T or M breaks the cost ceiling and Decision 2026-05-10.04c.
- Per page regeneration is capped at 3 through `story_pages.regeneration_count`; enforce it here, not in the UI alone.
- Long running work is meant to run behind QStash (`apps/creator/app/api/webhooks/qstash/[task]`), not inside a request handler.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
