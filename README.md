# swiStories

Story books for children: Bible stories and character-building stories with Christian values.

- **creator.swistories.com** (`apps/creator`): a parent, teacher, or children's ministry leader turns an idea into a story book, and checks every page before a child sees it.
- **swistories.com** (`apps/reader`, not built yet): a child reads the book, with a grown-up nearby. No account for the child, no ads, no tracking.

swiStories is a product of Veloxspire.

## Status

Being rebuilt on a new stack. The order of work is in [docs/superpowers/roadmap.md](docs/superpowers/roadmap.md); the direction is in [docs/superpowers/specs/2026-12-24-new-direction-design.md](docs/superpowers/specs/2026-12-24-new-direction-design.md). The foundation (roadmap item 1) is in: the creator app shows a placeholder page.

## Stack

Next.js 16 · React 19 · TypeScript 6 strict · Tailwind CSS v4 · shadcn `base-nova` · Supabase Auth and Postgres · Drizzle ORM · Trigger.dev v4 · Cloudflare R2 · Resend · PayMongo · Vitest · ESLint · Turborepo · Vercel

## Quickstart

Node 24 (`.nvmrc`).

```bash
npm install
npm run dev          # the creator on http://localhost:3000
```

No environment values are needed to install, lint, typecheck, test, or build. `.env.example` lists the values the later features read; copy it to `apps/creator/.env.local`.

```bash
npm run lint
npm run typecheck
npm run test
npm run db:check
npm run build
```

## Working in this repo

[AGENTS.md](AGENTS.md) holds the rules for people and for AI tools: the layout, the commands, the workflow, and what not to do. `main` is the only long-lived branch and it is what is live: every change is made on its own branch and arrives as a pull request with `ci` green. Every other branch gets a Preview, which uses the dev services.

## License

Proprietary © Veloxspire Information Technology Solutions. All rights reserved.
