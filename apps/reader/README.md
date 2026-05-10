# apps/reader — Phase 2 placeholder

`swistory.com` — public reader platform. Deferred per Decision 2026-05-10.04.

This directory exists so the workspace topology (`apps/creator`, `apps/reader`, `apps/kids`) is locked in from day one. No code lands here until Phase 1 ships and a separate Phase 2 build prompt is convened.

When Phase 2 begins, this app inherits:
- `packages/ui` (light theme, swi tokens)
- `packages/shared` (db schema, types, AI abstractions)
- The same monorepo, same Vercel project, same Drizzle migrations

Until then: do not add `package.json`, do not add routes, do not add a Vercel config.
