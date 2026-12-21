import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, isUuidV7 } from '@hsc/db';
import { testPrisma } from '@/lib/auth/test-helpers';
import { parseHostInput } from './host-input';
import { runMonitor } from './monitor';
import { rollUpSamples } from './rollup';
import { HEALTH_KEYS, storeHostInput } from './store';

const prisma = testPrisma();
const DAY = 24 * 60 * 60_000;
const now = new Date('2026-12-21T12:00:00Z');

async function store(lines: string, at = now) {
  const client = new pg.Client({ connectionString: process.env['TEST_DATABASE_URL'] });
  await client.connect();
  try {
    await storeHostInput(client, parseHostInput(lines), at);
  } finally {
    await client.end();
  }
}
const clear = async () => {
  await prisma.resourceSample.deleteMany();
  await prisma.systemHealth.deleteMany({
    where: { key: { in: [...Object.values(HEALTH_KEYS), 'monitor.state'] } },
  });
};
beforeEach(clear);
afterAll(async () => {
  await clear();
  await prisma.$disconnect();
});

const STAT = 'STAT {"Name":"hsc-web-1","CPUPerc":"2.00%","MemUsage":"700MiB / 768MiB"}';

describe('host input', () => {
  it('stores samples and health rows with application UUIDs, and updates them in place', async () => {
    const lines = `${STAT}\nDISK 10 100\nBACKUP dump ok\nBACKUP base ok\n`;
    await store(lines);
    await store(lines);
    const samples = await prisma.resourceSample.findMany();
    expect(samples).toHaveLength(2);
    expect(samples.every((s) => isUuidV7(s.id) && s.service === 'web')).toBe(true);
    const rows = await prisma.systemHealth.findMany({
      where: { key: { in: Object.values(HEALTH_KEYS) } },
    });
    expect(rows.map((r) => r.key).sort()).toEqual([
      'backup.base',
      'backup.dump',
      'host.disk',
      'host.sample',
    ]);
  });
});

describe('runMonitor', () => {
  const run = async (at: Date, ok = true) => {
    const sent: string[] = [];
    await runMonitor({
      prisma,
      now: at,
      notify: (text) => {
        sent.push(text);
        return Promise.resolve(ok);
      },
    });
    return sent;
  };

  it('sends each new condition once, retries a failed send and announces recovery', async () => {
    await store('DISK 90 100\nBACKUP dump ok\nBACKUP base ok\n' + STAT);
    expect(await run(now, false)).toEqual(['Disk is 90% full (critical).']);
    expect(await run(now)).toEqual(['Disk is 90% full (critical).']);
    expect(await run(now)).toEqual([]);
    await store(`DISK 10 100\n${STAT}`);
    expect(await run(now)).toEqual(['Resolved: disk.critical']);
    expect(await run(now)).toEqual([]);
  });

  it('notices when the host stops reporting', async () => {
    await store(`${STAT}\nBACKUP dump ok\nBACKUP base ok\n`);
    expect(await run(now)).toEqual([]);
    const later = await run(new Date(now.getTime() + 10 * 60_000));
    expect(later).toEqual(['No resource sample from the host for over 5 minutes.']);
  });
});

describe('rollUpSamples', () => {
  const add = (ageMs: number, memBytes: number, cpuPercent = 1) =>
    prisma.resourceSample.create({
      data: {
        id: uuidv7(),
        sampledAt: new Date(now.getTime() - ageMs),
        service: 'db',
        intervalSeconds: 60,
        cpuPercent,
        memBytes,
        memLimitBytes: 1000,
      },
    });

  it('keeps a week of minutes, rolls older ones into 15 minutes and drops after 30 days', async () => {
    await add(60_000, 1);
    await add(8 * DAY - 60_000, 100, 1);
    await add(8 * DAY - 120_000, 300, 3);
    await add(31 * DAY, 5);
    expect((await rollUpSamples(prisma, now)).rolledUp).toBe(2);
    const rows = await prisma.resourceSample.findMany({ orderBy: { sampledAt: 'asc' } });
    expect(rows.map((r) => [r.intervalSeconds, Number(r.memBytes), r.cpuPercent])).toEqual([
      [900, 300, 2],
      [60, 1, 1],
    ]);
    expect((await rollUpSamples(prisma, now)).rolledUp).toBe(0);
  });
});
