# apps/creator

## Overview

The Phase 1 creator tool at app.swistory.com. A Next.js 16.2 App Router app that owns every route, API endpoint, webhook, and the single theme token file for the whole monorepo. Most pages and routes are phase stubs that render a placeholder or return 501 until their phase (1F to 1L) lands.

## Stack

Next.js 16.2 (Turbopack, `typedRoutes`, `reactStrictMode`), React 19, Tailwind v4 through `@tailwindcss/postcss`, Clerk 7, `@react-pdf/renderer`, Radix UI primitives, `@dnd-kit`, Sentry, PostHog, Zod 4. Extends `@swistory/config-typescript/nextjs.json`.

## Key files

| File | Owns |
|---|---|
| `app/globals.css` | Every `--swi-*` theme token plus the Tailwind `@theme` bridge. The only place hex values may appear. |
| `app/layout.tsx` | Root layout, Inter font, metadata, mounts `SiteFooter` on every page |
| `app/_components/site-footer.tsx` | `STANDARD_DISCLAIMER` (verbatim, also required on PDFs and published pages) and the tagline |
| `app/(auth)/sign-in`, `app/(auth)/sign-up` | Clerk catch all routes, Phase 1F |
| `app/(create)/create`, `app/(create)/stories/[id]/draft` | Prompt form and draft review, Phase 1G |
| `app/(dashboard)/*` | Dashboard empty state (tagline, DoD #9), story list, editor, preview, settings |
| `app/api/stories/**` | Story creation (1G), illustrate (1H), PDF export (1J) |
| `app/api/webhooks/{clerk,paymongo,qstash/[task]}` | Inbound webhooks; excluded from the middleware matcher |
| `middleware.ts` | No op pass through until Phase 1F; rename to `proxy.ts` then (see `DEFERRED.md`) |
| `next.config.ts` | `turbopack.root` pinned to the monorepo root, `transpilePackages`, image `remotePatterns` for R2, Imagen, Clerk |

## Commands

```bash
npm run dev --workspace @swistory/creator        # next dev --turbo on :3000
npm run typecheck --workspace @swistory/creator
npm run build --workspace @swistory/creator
```

## Conventions

- Route groups `(auth)`, `(create)`, `(dashboard)` organise the URL space; the URL itself has no group segment.
- Dynamic route params are a `Promise` in Next 16: `const { id } = await params`.
- Import shared code through `@swistory/shared/<subpath>` and `@swistory/ui/<component>`; never reach into `packages/*` by relative path.
- Style with `bg-swi-*`, `text-swi-*`, `rounded-swi`, `shadow-swi-*`, `font-display`. Never a raw hex or a SwiVerse color.
- Product copy says "create", "creator", "reader", "illustrated story", "pages". No emojis, no Taglish.
- Every page carries the footer disclaimer and the tagline "Imagine it. It's real." appears on the empty dashboard.

## Gotchas

- `app/page.tsx` and the dashboard both render the tagline. DoD #9 checks the dashboard empty state.
- The footer disclaimer is mandated verbatim by the build prompt and contains "Generated" and "Users". Do not reword it to satisfy the vocabulary rule.
- Lint is an echo placeholder here; `typecheck` is the only real gate until the ESLint block in `DEFERRED.md` lifts.
- Webhook routes are excluded from `middleware.ts` matching on purpose; keep that exclusion when Clerk middleware lands.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
