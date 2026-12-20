import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const TEST_DATABASE_URL =
  process.env['TEST_DATABASE_URL'] ??
  'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_test';

/** Apply committed migrations to the empty test database before integration tests. */
export default function setup(): void {
  process.env['TEST_DATABASE_URL'] = TEST_DATABASE_URL;
  execFileSync('pnpm', ['--filter', '@hsc/db', 'migrate:deploy'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'inherit',
    shell: true,
  });
}
