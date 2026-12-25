import { existsSync } from "node:fs";
import { join } from "node:path";
import { manifests, readRepoFile, repoRoot, sourceFiles } from "./repo-files";

// Roadmap item 1: no old vendor is left. These went with the old direction.
const BANNED = [
  /^@clerk\//,
  /^@upstash\//,
  /^@google-cloud\//,
  /^@radix-ui\//,
  /^@sentry\//,
  /^posthog/,
  /^@dnd-kit\//,
];

describe("old vendors", () => {
  it("finds the root and workspace manifests", () => {
    expect(manifests()).toEqual(
      expect.arrayContaining(["package.json", "apps/creator/package.json", "packages/shared/package.json"]),
    );
  });

  it("no manifest names an old vendor", () => {
    for (const file of manifests()) {
      const manifest = JSON.parse(readRepoFile(file)) as Record<string, Record<string, string> | undefined>;
      const names = Object.keys({
        ...manifest.dependencies,
        ...manifest.devDependencies,
        ...manifest.peerDependencies,
      });
      expect(
        names.filter((name) => BANNED.some((vendor) => vendor.test(name))),
        file,
      ).toEqual([]);
    }
  });

  it("no source file imports an old vendor", () => {
    const importsOldVendor = /from\s+["'](@clerk|@upstash|@google-cloud|@radix-ui|@sentry|posthog)/;
    expect(sourceFiles().filter((file) => importsOldVendor.test(readRepoFile(file)))).toEqual([]);
  });
});

describe("placeholder workspaces", () => {
  // Each has a README stating its gate; a manifest would make npm treat it as a workspace.
  it.each(["apps/reader", "packages/ads", "packages/content-review"])(
    "%s has no manifest",
    (folder) => {
      expect(existsSync(join(repoRoot, folder, "package.json"))).toBe(false);
      expect(existsSync(join(repoRoot, folder, "README.md"))).toBe(true);
    },
  );

  // Removed on the engineer's word (2026-12-24): there is no separate children's app. Children
  // read on swistories.com (apps/reader) with no account.
  it.each(["apps/kids", "packages/ui-kids"])("%s is gone", (folder) => {
    expect(existsSync(join(repoRoot, folder))).toBe(false);
  });
});
