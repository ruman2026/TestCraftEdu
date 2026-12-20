import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Mirror apps/web tsconfig paths (`@/` -> apps/web/src).
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'apps/web/src') } },
  test: {
    include: ['{apps,packages,tools}/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.int.test.ts'],
    environment: 'node',
  },
});
