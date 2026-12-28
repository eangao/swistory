import { existsSync } from "node:fs";
import { join } from "node:path";
import { manifests, readRepoFile, repoRoot, sourceFiles } from "./repo-files";

type Manifest = { name: string; scripts?: Record<string, string> };

const workspaceManifests = () =>
  manifests()
    .filter((file) => file !== "package.json")
    .map((file) => ({ file, manifest: JSON.parse(readRepoFile(file)) as Manifest }));

describe("the checks are real", () => {
  it("every workspace with source lints with eslint, not an echo", () => {
    const withSource = workspaceManifests().filter(({ file }) => !file.startsWith("packages/config/"));
    expect(withSource.length).toBeGreaterThanOrEqual(4);
    for (const { file, manifest } of withSource) {
      expect(manifest.scripts?.lint, file).toBe("eslint .");
      expect(manifest.scripts?.typecheck, file).toMatch(/tsc --noEmit$/);
    }
  });

  it("no script is an echo placeholder", () => {
    for (const file of manifests()) {
      const { scripts = {} } = JSON.parse(readRepoFile(file)) as Manifest;
      for (const [name, script] of Object.entries(scripts)) {
        expect(script, `${file} ${name}`).not.toMatch(/^echo /);
      }
    }
  });

  it("ci runs every check on the pinned Node", () => {
    const ci = readRepoFile(".github/workflows/ci.yml");
    for (const step of [
      "npm ci",
      "npm run lint",
      "npm run typecheck",
      "npm run test",
      "npm run db:check",
      "npm run build",
    ]) {
      expect(ci).toContain(`- run: ${step}\n`);
    }
    // `main` is the only long-lived branch, and what is live. Every pull request runs ci too.
    expect(ci).toMatch(/^on:\r?\n {2}pull_request:\r?\n {2}push:\r?\n {4}branches: \[main\]\r?\n/m);
    expect(ci).toContain("node-version-file: .nvmrc");
    expect(readRepoFile(".nvmrc").trim()).toBe("24");
  });

  it("drizzle-kit loads its config with no database", () => {
    const config = readRepoFile("drizzle.config.ts");
    expect(config).not.toMatch(/throw new Error/);
    expect(config).toContain('process.env.DATABASE_MIGRATE_URL ?? ""');
    // Item 2 owns the migrations folder and relies on the casing.
    expect(config).toContain('out: "./packages/shared/lib/db/migrations"');
    expect(config).toContain('casing: "snake_case"');
  });

  // The roadmap puts later items' code in folders beside src/ (bible/, stages/, read-mode/).
  // Those items do not own the tsconfig, so it must already cover them.
  it.each(["packages/story-engine/tsconfig.json", "packages/ui/tsconfig.json"])(
    "%s typechecks every folder of its package",
    (file) => {
      const { include } = JSON.parse(readRepoFile(file)) as { include: string[] };
      expect(include).toEqual(["**/*.ts", "**/*.tsx"]);
    },
  );

  it("later items' folders can be imported without a manifest change", () => {
    const engine = JSON.parse(readRepoFile("packages/story-engine/package.json")) as { exports: Record<string, string> };
    const ui = JSON.parse(readRepoFile("packages/ui/package.json")) as { exports: Record<string, string> };
    expect(engine.exports["./*"]).toBe("./*/index.ts");
    expect(ui.exports["./read-mode"]).toBe("./read-mode/index.ts");
  });

  // next/font/google downloads the fonts from Google on every build. That failed twice on the
  // foundation's own PR, once on the engineer's computer and once in ci. The files are in the repo.
  it("a build fetches no font: the fonts are files in the repo", () => {
    expect(sourceFiles().filter((file) => /next\/font\/google/.test(readRepoFile(file)))).toEqual([]);
    for (const file of ["baloo-2-latin-wght-normal.woff2", "nunito-latin-wght-normal.woff2", "LICENSE-baloo-2.txt", "LICENSE-nunito.txt"]) {
      expect(existsSync(join(repoRoot, "packages/ui/fonts", file)), file).toBe(true);
    }
    const layout = readRepoFile("apps/creator/src/app/layout.tsx");
    expect(layout).toContain('from "next/font/local"');
    expect(layout).toContain('variable: "--font-baloo"');
    expect(layout).toContain('variable: "--font-nunito"');
  });

  it("drizzle-kit reads the same env file the app does", () => {
    const config = readRepoFile("drizzle.config.ts");
    expect(config).toContain('loadEnvConfig("./apps/creator")');
    expect(readRepoFile(".env.example")).toContain("apps/creator/.env.local");
  });
});
