# swiStory

> AI-powered illustrated story creation SaaS — *"Imagine it. It's real."*

[app.swistory.com](https://app.swistory.com) — creator tool (Phase 1, in build)
[swistory.com](https://swistory.com) — reader platform (Phase 2, deferred)
[kids.swistory.com](https://kids.swistory.com) — kids reader (Phase 3, **quadruple-gated**)

swiStory is the first product in the Veloxspire creative-tools **swi** family. Operating brand of **Veloxspire Information Technology Solutions** (sole proprietorship, DTI BN 8163583).

## Status

| Phase | Surface | State |
|---|---|---|
| 1 | `apps/creator/` (app.swistory.com) | **Active build** — MVP target 2026-06-30 |
| 2 | `apps/reader/` (swistory.com) | Deferred (placeholder) |
| 3 | `apps/kids/` (kids.swistory.com) | **DO NOT BUILD** — quadruple regulatory gate |

See `apps/kids/README.md` for the gating rules.

## Stack

Next.js 16.2 · TypeScript 6 strict · Tailwind v4 · ShadcnUI · Drizzle ORM · Clerk Core 3 · Supabase Postgres · Cloudflare R2 · Upstash QStash + Redis · PayMongo · Claude Sonnet 4 · Imagen 3 · Claude Vision · React-PDF · Vercel

## Quickstart

```bash
# 1. Install
npm install

# 2. Copy env template and fill in
cp .env.example .env.local
# edit .env.local

# 3. Generate + apply Drizzle migration to Supabase
npm run db:generate
npm run db:migrate

# 4. Dev
npm run dev          # all apps in parallel (creator on :3000)
```

## Repo conventions

- Default branch: `dev`
- Package manager: **npm** (mirrors PlainDoc)
- Commit author: `Elmar A. Angao <elmarcera@gmail.com>`
- All external providers behind interfaces in `packages/shared/lib/` — switching a provider must be a config change, not a rewrite.
- Schema migrations only via `drizzle-kit generate` + `drizzle-kit migrate`. Never hand-edit tables.
- Theme tokens only via CSS variables in `apps/creator/app/globals.css`. No hex literals elsewhere.

## Brand discipline

- Light theme only. Cream / warm earthy palette. **Never** use SwiVerse colors (dark + purple + pink) on swiStory surfaces.
- Voice: "create" not "generate", "creator" not "user", "reader" not "viewer", "illustrated story" not "AI art book", "pages" as the unit of pricing.
- No emojis in product UI. No Taglish — global English only.
- The "swi" prefix is reserved for the top-level brand. No feature names use it.

## License

Proprietary © Veloxspire Information Technology Solutions. All rights reserved.
