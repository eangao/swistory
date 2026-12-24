// @ts-check
import { fileURLToPath } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Absolute, so the rule finds the app whichever workspace `eslint .` runs in.
const creatorApp = fileURLToPath(new URL("../../../apps/creator/", import.meta.url));

/**
 * The one ESLint flat config for the whole repo, following SwiVerse: eslint-config-next
 * (core web vitals and typescript). The root eslint.config.mjs re-exports it, and each
 * workspace's `eslint .` finds that file by walking up.
 */
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The Next.js rules that look for pages need to know where the app is.
    settings: { next: { rootDir: creatorApp } },
  },
  globalIgnores([
    "**/.next/**",
    "**/.turbo/**",
    "**/.trigger/**",
    "**/node_modules/**",
    "**/coverage/**",
    "**/next-env.d.ts",
    ".claude/**",
    ".superpowers/**",
    ".worktrees/**",
    "docs/**",
  ]),
]);
