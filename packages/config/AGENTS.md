# packages/config

## Overview

Two small workspace packages that hold the presets every other workspace uses: the TypeScript configs and the one ESLint config. They are matched by the `packages/config/*` workspace glob and have no build step. Tailwind v4 is configured in CSS (`packages/ui/styles/theme.css`), so there is no Tailwind preset.

## Key files

| File | Owns |
|---|---|
| `typescript/base.json` | The strict baseline: ES2022, `moduleResolution: Bundler`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns` |
| `typescript/library.json` | Extends base for packages: `noEmit` |
| `typescript/nextjs.json` | Extends base for the apps: DOM libs, `jsx: preserve`, the `next` plugin |
| `eslint/index.js` | The flat config for the whole repo: `eslint-config-next` (core web vitals and typescript), following SwiVerse, plus the ignores |

## Conventions

- Every workspace `tsconfig.json` extends one of the TypeScript presets and sets only `include`, `exclude`, `jsx`, `lib`, `types`, and `paths`.
- TypeScript 6 loads no `@types` package unless it is listed, so each workspace lists `types` (`node`, `vitest/globals`, and `@testing-library/jest-dom` where components are tested).
- The root `eslint.config.mjs` re-exports `eslint/index.js`. Each workspace's `lint` script is `eslint .`, which finds the root file by walking up. There is no Prettier: match the file you are in.

## Gotchas

- Do not relax a strict flag or turn a lint rule off to get green; fix the code.
- `eslint/index.js` gives the Next.js rules an absolute path to `apps/creator`. When `apps/reader` gets its manifest, add it there.
- The presets are referenced by package name (`@swistory/config-typescript/base.json`), so `npm install` must have run before `tsc` can find them.
