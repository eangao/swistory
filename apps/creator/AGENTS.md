# apps/creator

## Overview

creator.swistory.com: where a parent, teacher, or children's ministry leader turns an idea into a checked story book. A Next.js App Router app. It also holds the Trigger.dev tasks, which run on the worker, not on Vercel.

After the foundation (roadmap item 1) it has one page, a placeholder in the new look. Items 3, 8, 9, and 13 add the screens; item 6 adds the making job.

## Key files

| File | Owns |
|---|---|
| `src/app/layout.tsx` | The root layout: Baloo 2 and Nunito through `next/font/local` from the files in `packages/ui/fonts`, as the `--font-baloo` and `--font-nunito` variables the theme reads |
| `src/app/page.tsx` | The placeholder page. Item 3 replaces it with the landing page. |
| `src/app/globals.css` | Imports Tailwind, `tw-animate-css`, shadcn's layer, and the theme from `@swistory/ui`; tells Tailwind to scan `packages/ui`. No values of its own. |
| `src/trigger/` | The Trigger.dev tasks. `ping.ts` is the only one so far. |
| `trigger.config.ts` | Task folder, retries, ffmpeg on the worker; the project comes from `TRIGGER_PROJECT_REF` |
| `next.config.ts` | Typed routes, `transpilePackages`, Turbopack pinned to the monorepo root. Reads no env value. |
| `components.json` | shadcn `base-nova`, pointing at `@swistory/ui` |

## Commands

```bash
npm run dev --workspace @swistory/creator         # next dev on :3000
npm run build --workspace @swistory/creator
npm run typecheck --workspace @swistory/creator   # next typegen, then tsc
npx vitest run apps/creator                       # from the repo root
```

## Conventions

- Everything is under `src/`. Import inside the app through `@/` (maps to `src/`), and from the packages by name: `@swistory/ui/components/button`, `@swistory/shared/env`.
- Dynamic route params are a `Promise` in Next 16: `const { id } = await params`.
- Pages are server components by default. A component used by both apps belongs in `packages/ui`; one only this app uses goes in `src/components/`.
- Style with the token utilities only (`bg-swi-*`, `text-swi-*`, `border-swi-*`, `rounded-swi-*`, `font-display`). A bare number such as a size may be an arbitrary value; a colour never.
- Controls are at least `min-h-swi-touch` (44px). Build every screen for a phone first; most parents are on one.
- A link to a page that does not exist fails typecheck (typed routes). Add the page first.

## Gotchas

- The build must work with no env values: do not read env in `next.config.ts`, at module top level, or in anything the root layout imports. Read through `@swistory/shared/env` inside the function that needs the value.
- There is no proxy yet, so no page is guarded. Item 3 adds `src/proxy.ts` (Next 16's name for middleware) with sign in.
- Trigger.dev finds every file in `src/trigger` except tests. A helper that is not a task still gets bundled for the worker, so keep browser-only code out of that folder.
- A component test needs `/** @vitest-environment jsdom */` on its first line.
