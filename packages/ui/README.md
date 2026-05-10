# @swistory/ui

Light-theme component library bound to swi tokens (cream surfaces, warm earthy accents). Components rely on `apps/creator/app/globals.css` providing the `--swi-*` CSS variables and the Tailwind `@theme` bridge.

## Conventions

- Never hard-code hex colors. Always use `bg-swi-*` / `text-swi-*` / `border-swi-*` utilities.
- Never reference SwiVerse colors (`#0a0a12`, `#7c5cfc`, `#ec4899`).
- Components are server-renderable by default. Add `"use client"` only when interactivity demands it.
- Prefer composition over configuration: small primitives that compose, not god-components with 30 props.

## Phase 1B status

Skeleton only. Full component buildout (form controls, dialog, dropdown, slider, tabs, story-card, page-card, layout-template-picker, etc.) lands during Phase 1G–1I when actual feature pages need them.
