# @swistory/story-engine

## Overview

Everything about making a book: the book's shape, the provider boundary with a mock adapter for each capability, the job stages, the prompts, the Bible lookup, and the downloads.

After the foundation (roadmap item 1) it is an empty package: a manifest and `src/index.ts`, which exports nothing. Roadmap item 2 fills it with the contract, the providers, the mocks, and the sample book.

## Who owns what

From `docs/superpowers/roadmap.md`. Folders are created by the item that owns them, beside `src/`. The tsconfig already typechecks every folder, and `@swistory/story-engine/<folder>` already resolves to `<folder>/index.ts`, so an item needs no change to the manifest.

| Folder | Item |
|---|---|
| contract, providers, mocks, sample | 2 |
| `bible/` | 5 |
| `stages/` | 6 |
| `export/` | 7 |
| `providers/anthropic*`, `prompts/` | 10 |
| `providers/fal-image*`, `styles/` | 11 |
| `providers/fal-voice*` | 12 |

## Conventions

- One interface per capability (story plan, story, rewrite, faithfulness check, picture, picture safety check, voice, screen). App code and the stages depend on the interface.
- The registry reads `PROVIDER_<CAPABILITY>=<provider>:<model>`. Unset means the mock adapter: sample files, no spend.
- Only an adapter's own file imports its vendor's package.
- Every provider call is logged with its cost.
- Bible verses come from the lookup, never from a model.

## Gotchas

- `@anthropic-ai/sdk` is already a dependency here, at SwiVerse's version, for item 10. Nothing imports it yet.
- A cloud session never calls a real provider. Real runs are the engineer's, in item 15.
