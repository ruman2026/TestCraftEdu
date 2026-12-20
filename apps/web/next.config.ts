import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  // Standalone output for the production image (PRD M.2). Server entry: apps/web/server.js.
  output: 'standalone',
  // Monorepo root so workspace packages are traced into the standalone bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@hsc/db', '@hsc/runtime', '@hsc/content-format'],
  serverExternalPackages: ['pg', 'pg-boss'],
  // `forbidden()` renders app/forbidden.tsx with HTTP 403 (SYS-03). Still experimental in Next 16.5.3.
  experimental: { authInterrupts: true },
  // The Gate 1 gallery lives in *.preview.tsx files, compiled only when NEXT_PUBLIC_PREVIEW=1 (dev/CI screenshots).
  // A production build never sees them; CI greps the build output to prove it.
  pageExtensions:
    process.env.NEXT_PUBLIC_PREVIEW === '1' ? ['tsx', 'ts', 'preview.tsx'] : ['tsx', 'ts'],
  // Lets two dev servers (gallery + flows E2E) run side by side; unset = the default .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
  reactStrictMode: true,
};

export default config;
