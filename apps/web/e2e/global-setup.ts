import { Client } from 'pg';

/** Passwords for the app roles of the E2E database (the deploy step of DEPLOYMENT §2.6). */
export default async function setup(): Promise<void> {
  const client = new Client({
    connectionString:
      process.env.E2E_DATABASE_URL ??
      'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_e2e',
  });
  await client.connect();
  try {
    for (const role of ['app_web', 'app_worker'])
      await client.query(`ALTER ROLE ${role} PASSWORD 'hsc_test_password'`);
  } finally {
    await client.end();
  }
}
