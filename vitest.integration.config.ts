import { defineConfig } from 'vitest/config';

// Real PostgreSQL only (CLAUDE.md testing rules). Start it with:
//   docker compose -f infra/docker-compose.dev.yml --profile test up -d --wait db-test
export default defineConfig({
  test: {
    include: ['{apps,packages,tools}/**/*.int.test.ts'],
    exclude: ['**/node_modules/**'],
    environment: 'node',
    globalSetup: ['./tests/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
