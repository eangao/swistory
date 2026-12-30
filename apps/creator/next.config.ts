import path from "node:path";
import type { NextConfig } from "next";

// No env is read here: a build must work with no values set (ci has none). Values are parsed on
// first use through @swistory/shared/env.
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Pin Turbopack to the monorepo root so a stray lockfile above it is ignored.
  turbopack: {
    root: path.resolve(__dirname, "../.."),
  },
  // Loaded by Node as they are: pdfkit reads its font tables from disk, and canvas is native.
  serverExternalPackages: ["pdfkit", "@napi-rs/canvas"],
  // Workspace packages export TypeScript source, with no build step of their own.
  transpilePackages: ["@swistory/shared", "@swistory/story-engine", "@swistory/ui"],
  // The sample book's files and the names of the style samples are read at run time, so a build does
  // not see them by itself.
  outputFileTracingIncludes: {
    "/sample-files/*": ["../../packages/story-engine/sample/files/**/*"],
    "/create": ["./public/styles/*.webp"],
  },
};

export default config;
