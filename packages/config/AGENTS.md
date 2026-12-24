# packages/config

## Overview

Three tiny workspace packages that hold the shared presets every other workspace extends: TypeScript configs, ESLint flat configs, and a Tailwind token bridge. They are matched by the `packages/config/*` workspace glob and have no build step.

## Key files

| File | Owns |
|---|---|
| `typescript/base.json` | Strict baseline: ES2022, `moduleResolution: Bundler`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns` |
| `typescript/library.json` | Extends base for packages: `noEmit`, declarations and source maps on |
| `typescript/nextjs.json` | Extends base for the creator app: DOM libs, `jsx: preserve`, the `next` plugin |
| `eslint/index.js` | Base flat config: `no-explicit-any` error, `consistent-type-imports` with separate type imports, unused vars allowed with `_` prefix, `no-console` warn except `warn` and `error`, prettier last |
| `eslint/nextjs.js` | Extends base for Next apps |
| `tailwind/base.ts` | Tailwind config fragment mapping `swi.*` colors, fonts, radii, shadows to `var(--swi-*)` |

## Conventions

- Every workspace `tsconfig.json` extends one of these three TypeScript presets; do not redefine compiler options locally beyond `include`, `exclude`, and `jsx`.
- Prefer `import type` and separate type imports; the ESLint preset enforces it once lint is live.
- Theme tokens are named here but valued in `apps/creator/app/globals.css`. Add a token in both places.

## Gotchas

- The ESLint presets are scaffolded but not consumed. A `config-protection` hook on the build host blocked creating `eslint.config.*`, so every workspace `lint` script is an echo placeholder. `DEFERRED.md` holds the resolution steps; do not ship Phase 1 without real lint.
- `eslint/package.json` lists `eslint-config-next` but `nextjs.js` does not yet spread it. Wire it when the block lifts.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
