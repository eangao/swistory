# Project instructions

This is a web app that creates illustrated story books for children: Bible stories and character-building stories with Christian values. An adult creates and approves each book; a child reads it in Read mode.

## Read first

- `docs/PRD.md`: what the product does and its rules.
- `docs/ARCHITECTURE.md`: stack, data model, provider interface, pipeline.
- `docs/PROMPTS.md`: prompt templates, Zod schemas, picture style config.
- `docs/UI-SPEC.md` and `docs/mock/*.html`: the screens.
- `docs/BUILD-PLAN.md`: build order. Work on one phase at a time.

If a request conflicts with these docs, say so and ask before changing direction. When a decision changes, update the doc in the same change.

## Stack

Next.js (App Router), TypeScript, Supabase PostgreSQL, Drizzle ORM, Zod, GSAP for Read mode, fal.ai for images and video.

## Rules that must hold

1. **Every AI call goes through `StoryProviders`** in `src/server/providers/`. No UI component or server action imports an AI SDK directly.
2. **Demo mode always works.** With no API keys, the full flow runs on the sample book in `src/demo/`. Any new provider method needs a demo implementation in the same change.
3. **AI output is parsed with Zod** before it is saved or shown. On failure, retry once, then show an error.
4. **Nothing unapproved reaches Read mode.** Read mode loads only books with status `approved`.
5. **Read mode collects nothing from the child**: no inputs, no accounts, no analytics on the child.
6. **Bible stories stay faithful to the passage** and always carry a scripture reference. Character-building stories are never labelled as Bible stories.
7. **The book is generated from the story prompt, never from the raw idea.** Save both.
8. **Keys stay on the server.** Storage is private; use signed URLs.
9. **Picture credits and video credits are separate** balances and are never converted into each other. Every paid action names which kind it uses.
10. **The image model never draws the title.** Cover titles and video thumbnails are rendered by the app over the art.
11. **Do not guess API details.** Check the fal.ai model page for endpoint IDs and input schemas before writing a call. The image endpoints are `google/nano-banana-2.1` and `google/nano-banana-2.1/edit`.

## Conventions

- Server actions in `src/server/actions/`, each validating its input with Zod.
- Picture styles only in `src/config/styles.ts`.
- Prompt templates only in `src/prompts/`, as typed functions.
- User-facing text in plain, simple English; keep strings in one place per screen so other languages can be added later.
- Touch targets at least 44 px in Create mode and 72 px in Read mode. Respect `prefers-reduced-motion`.

## Environments

Three databases: dev, staging, prod. Local development and Vercel previews use dev. No develop branch: use feature branches and merge to main.

## Commands

Fill these in when the project is set up:

```
dev:       
build:     
test:      
db:push:   
db:studio: 
```

## Before saying a task is done

- The flow still works in demo mode.
- Types check and the build passes.
- For UI changes, compare against the matching file in `docs/mock/`.
