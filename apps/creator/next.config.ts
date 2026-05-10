import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Pin Turbopack to the swistory monorepo root so it ignores any stray
  // ancestor lockfiles on the dev machine (Risk #4 mitigation: clean dev signal).
  turbopack: {
    root: path.resolve(__dirname, '../..'),
  },
  // Allow imports from the @swistory/shared workspace package without transpilation issues.
  transpilePackages: ['@swistory/shared', '@swistory/ui'],
  images: {
    remotePatterns: [
      // R2 public bucket (production)
      { protocol: 'https', hostname: 'media.swistory.com' },
      // R2 public bucket (any subdomain — dev / preview)
      { protocol: 'https', hostname: '*.r2.cloudflarestorage.com' },
      // Imagen 3 short-lived URLs (during the upload-to-R2 transit)
      { protocol: 'https', hostname: '*.googleapis.com' },
      // Clerk avatars
      { protocol: 'https', hostname: 'img.clerk.com' },
    ],
  },
};

export default config;
