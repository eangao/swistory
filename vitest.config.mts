import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The server-only guard throws outside the Next.js server bundle, so tests get a stand in.
const serverOnly = { "server-only": at("./tests/server-only-stub.ts") };

function project(name: string, folder: string, alias: Record<string, string> = {}) {
  return {
    resolve: { alias: { ...serverOnly, ...alias } },
    // The automatic JSX runtime, so a .tsx file needs no React import under test (as in Next).
    esbuild: { jsx: "automatic" as const },
    test: {
      name,
      include: [`${folder}/**/*.test.ts`, `${folder}/**/*.test.tsx`],
      exclude: ["**/node_modules/**", "**/.next/**", "**/.trigger/**"],
      // Node by default; a component test opts in with `/** @vitest-environment jsdom */`.
      environment: "node",
      globals: true,
      setupFiles: [at("./vitest.setup.ts")],
    },
  };
}

export default defineConfig({
  test: {
    projects: [
      project("creator", "apps/creator", { "@": at("./apps/creator/src") }),
      project("shared", "packages/shared"),
      project("ui", "packages/ui"),
      project("story-engine", "packages/story-engine"),
      // Guards that hold for the whole repo (vendors, colours, copy, env access).
      project("repo", "tests"),
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/lib/**/*.ts", "packages/*/components/**/*.tsx"],
      exclude: ["**/*.test.{ts,tsx}", "packages/shared/lib/db/**"],
    },
  },
});
