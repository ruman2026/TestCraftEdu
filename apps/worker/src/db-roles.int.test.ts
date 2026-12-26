import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// P1-S9: the roles are the security boundary (DATABASE_SCHEMA.md §3). Runs on its own freshly migrated
// database and connects as the real roles, never as the owner, for everything it asserts.

const OWNER = new URL(
  process.env['TEST_DATABASE_URL'] ??
    'postgresql://hsc_owner:hsc_test_password@localhost:5433/hsc_test',
);
const DB_NAME = `hsc_roles_${process.pid}`;
const ROOT = path.resolve(import.meta.dirname, '../../..');
const MIGRATION = path.join(ROOT, 'packages/db/prisma/migrations/0007_roles/migration.sql');
const PASSWORD = 'hsc_test_password';
const QUEUE = 'roles-test';

function url(user: string, database = DB_NAME): string {
  const u = new URL(OWNER);
  u.username = user;
  u.password = user === OWNER.username ? OWNER.password : PASSWORD;
  u.pathname = `/${database}`;
  return u.toString();
}

async function sql(user: string, text: string, database = DB_NAME) {
  const client = new pg.Client({ connectionString: url(user, database) });
  await client.connect();
  try {
    return await client.query(text);
  } finally {
    await client.end();
  }
}
const owner = (text: string, database?: string) => sql(OWNER.username, text, database);
const DENIED = /permission denied|must be owner/;

async function workerBoss(): Promise<PgBoss> {
  const boss = new PgBoss({ connectionString: url('app_worker'), max: 2, createSchema: false });
  boss.on('error', () => undefined);
  await boss.start();
  return boss;
}
async function webSend(): Promise<string | null> {
  const web = new PgBoss({
    connectionString: url('app_web'),
    max: 1,
    supervise: false,
    schedule: false,
    migrate: false,
    registerInstance: false, // as apps/web/src/lib/queue.ts
  });
  // Any background permission error is a failure: pg-boss reports it only through this event.
  const errors: string[] = [];
  web.on('error', (e) => errors.push(e.message));
  await web.start();
  try {
    const id = await web.send(QUEUE, { n: 1 });
    await new Promise((r) => setTimeout(r, 500));
    expect(errors).toEqual([]);
    return id;
  } finally {
    await web.stop({ graceful: false });
  }
}

beforeAll(async () => {
  await owner(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`, 'postgres');
  await owner(`CREATE DATABASE ${DB_NAME}`, 'postgres');
  execFileSync('pnpm', ['--filter', '@hsc/db', 'migrate:deploy'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: url(OWNER.username) },
    stdio: 'pipe',
    shell: true,
  });
  for (const r of ['app_web', 'app_worker', 'backup'])
    await owner(`ALTER ROLE ${r} PASSWORD '${PASSWORD}'`);
}, 120_000);

afterAll(async () => {
  await owner(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`, 'postgres');
});

// `prisma migrate dev` replays the files into a shadow database that has no `_prisma_migrations`.
it('every migration applies to an empty database without the history table', async () => {
  const shadow = `${DB_NAME}_shadow`;
  await owner(`DROP DATABASE IF EXISTS ${shadow} WITH (FORCE)`, 'postgres');
  await owner(`CREATE DATABASE ${shadow}`, 'postgres');
  const dir = path.dirname(path.dirname(MIGRATION));
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name)))
      await owner(readFileSync(path.join(dir, entry.name, 'migration.sql'), 'utf8'), shadow);
  } finally {
    await owner(`DROP DATABASE IF EXISTS ${shadow} WITH (FORCE)`, 'postgres');
  }
}, 60_000);

describe('pg-boss under the app roles', () => {
  async function roundTrip() {
    const boss = await workerBoss();
    try {
      await boss.createQueue(QUEUE, { warningQueueSize: 10 });
      expect(await webSend()).toBeTruthy();
      const jobs = await boss.fetch(QUEUE);
      expect(jobs).toHaveLength(1);
      await boss.complete(QUEUE, jobs[0]!.id);
    } finally {
      await boss.stop({ graceful: false });
    }
  }

  it('app_worker installs and runs queues; app_web can only send', roundTrip, 60_000);

  it('takes over a pgboss schema that the owner had installed before the roles existed', async () => {
    await owner('DROP SCHEMA pgboss CASCADE');
    const old = new PgBoss({ connectionString: url(OWNER.username), max: 2 });
    old.on('error', () => undefined);
    await old.start();
    await old.createQueue(QUEUE);
    await old.stop({ graceful: false });
    await owner(readFileSync(MIGRATION, 'utf8')); // re-runnable by design
    await roundTrip();
  }, 60_000);

  it('app_web cannot create or alter anything', async () => {
    for (const text of [
      'CREATE TABLE public.nope (id int)',
      'CREATE TABLE pgboss.nope (id int)',
      'CREATE SCHEMA nope',
      'ALTER TABLE "User" ADD COLUMN nope int',
      'DROP TABLE "Question"',
      'TRUNCATE "Session"',
      'DELETE FROM pgboss.queue',
    ])
      await expect(sql('app_web', text), text).rejects.toThrow(DENIED);
  });
});

describe('application tables', () => {
  const APPEND_ONLY = [
    'AuditLog',
    'QuestionVersion',
    'McqOption',
    'McqAnswerKey',
    'QuestionExplanation',
    'OptionExplanation',
    'CqSubQuestion',
    'CqSubQuestionAnswer',
    'QuestionVersionAsset',
    'StimulusGroup',
    'PaymentAuditLog', // 0016; re-revoked by the guarded block in 0007 (P2-S8b), which the re-run test replays
  ];

  it.each(['app_web', 'app_worker'])(
    '%s reads and inserts but never changes history',
    async (r) => {
      for (const t of APPEND_ONLY) {
        await expect(sql(r, `SELECT 1 FROM "${t}" LIMIT 1`)).resolves.toBeDefined();
        await expect(sql(r, `DELETE FROM "${t}"`), t).rejects.toThrow(DENIED);
        await expect(sql(r, `TRUNCATE "${t}"`), t).rejects.toThrow(DENIED);
      }
      await expect(sql(r, `UPDATE "AuditLog" SET "action" = 'x'`)).rejects.toThrow(DENIED);
      await expect(sql(r, 'DELETE FROM "_prisma_migrations"')).rejects.toThrow(DENIED);
      await expect(sql(r, 'DELETE FROM "Session"')).resolves.toBeDefined();
    },
  );

  it('only the worker may run the rollback functions', async () => {
    const call = `SELECT rollback_delete_stimulus(gen_random_uuid(), gen_random_uuid())`;
    await expect(sql('app_web', call)).rejects.toThrow(DENIED);
    await expect(sql('app_worker', call)).resolves.toBeDefined();
  });

  it('tables added by later migrations are granted automatically', async () => {
    await owner('CREATE TABLE "Phase2Probe" (id int)');
    for (const r of ['app_web', 'app_worker'])
      await expect(
        sql(
          r,
          'INSERT INTO "Phase2Probe" VALUES (1); UPDATE "Phase2Probe" SET id = 2; DELETE FROM "Phase2Probe"',
        ),
      ).resolves.toBeDefined();
    await owner('DROP TABLE "Phase2Probe"');
  });

  it('backup only reads; the worker can watch the WAL archiver', async () => {
    await expect(sql('backup', 'SELECT 1 FROM "User" LIMIT 1')).resolves.toBeDefined();
    await expect(sql('backup', 'DELETE FROM "Session"')).rejects.toThrow(DENIED);
    await expect(
      sql(
        'app_worker',
        'SELECT failed_count FROM pg_stat_archiver; SELECT sum(size) FROM pg_ls_waldir()',
      ),
    ).resolves.toBeDefined();
    await expect(sql('app_web', 'SELECT sum(size) FROM pg_ls_waldir()')).rejects.toThrow(DENIED);
  });

  it('the worker writes monitoring rows and the backup role can read them', async () => {
    await expect(
      sql(
        'app_worker',
        `INSERT INTO resource_sample VALUES (gen_random_uuid(), now(), 'web', 60, 1, 1, 2);
         DELETE FROM resource_sample`,
      ),
    ).resolves.toBeDefined();
    await expect(sql('backup', 'SELECT 1 FROM resource_sample')).resolves.toBeDefined();
  });

  it('sets the statement timeouts', async () => {
    const show = async (r: string) =>
      (await sql(r, 'SHOW statement_timeout')).rows[0].statement_timeout;
    expect(await show('app_web')).toBe('10s');
    expect(await show('app_worker')).toBe('2min');
  });
});
