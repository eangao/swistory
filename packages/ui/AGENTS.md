# @swistory/ui

## Overview

Light theme component library bound to the swi tokens. Components reference Tailwind utilities (`bg-swi-*`, `text-swi-*`, `rounded-swi`) that resolve to `--swi-*` CSS variables defined in `apps/creator/app/globals.css`. Phase 1B ships a skeleton (Button, RatingBadge, `cn`); the full set lands in Phases 1G to 1I as feature pages need it. The brand conventions are spelled out in `README.md` alongside this file.

## Stack

React 19 (peer), TypeScript, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`. Exported as source through `package.json` `exports`. Extends `@swistory/config-typescript/library.json` with `jsx: preserve` and DOM libs.

## Key files

| File | Owns |
|---|---|
| `lib/cn.ts` | `cn()` class composer (clsx + tailwind-merge) |
| `components/button.tsx` | `Button` with `cva` variants `primary`, `secondary`, `ghost`, `danger` and sizes `sm`, `md`, `lg` |
| `components/rating-badge.tsx` | `RatingBadge` for `K`, `T`, `M` using `bg-swi-rating-*` |
| `README.md` | Brand conventions for this package (no hex, no SwiVerse colors, server renderable by default, composition over configuration) |

## Commands

```bash
npm run typecheck --workspace @swistory/ui
```

## Conventions

- Add an `exports` entry in `package.json` for every new component; consumers import `@swistory/ui/<name>`.
- Variants go through `cva`; merge the caller's `className` last with `cn()`.
- Components are server components by default. Add `"use client"` only when the component needs state or events.
- Follow the vocabulary rule in visible text ("Kids", "Teen", "Mature", "creator"); no emojis.

## Gotchas

- This package has no Tailwind config and no CSS of its own. Utilities only work because the consuming app's `globals.css` declares the `@theme` bridge. A new app must copy that bridge before using these components.
- `packages/config/tailwind/base.ts` mirrors the same token names for any Tailwind v3 style config consumer; keep the two lists in sync when adding a token.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
