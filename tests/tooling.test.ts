import { manifests, readRepoFile } from "./repo-files";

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
});
