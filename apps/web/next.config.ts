import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  // Standalone output for the production image (PRD M.2). Server entry: apps/web/server.js.
  output: 'standalone',
  // Monorepo root so workspace packages are traced into the standalone bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@hsc/db', '@hsc/runtime'],
  serverExternalPackages: ['pg'],
  poweredByHeader: false,
  reactStrictMode: true,
};

export default config;
