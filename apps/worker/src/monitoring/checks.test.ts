import { describe, expect, it, vi } from 'vitest';
import { evaluate, plan, REMINDER_MS, type Facts } from './checks';
import { createTelegramNotify } from './telegram';

const now = new Date('2026-12-21T12:00:00Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

const healthy = (over: Partial<Facts> = {}): Facts => ({
  now,
  since: ago(60 * 24 * 30),
  archiving: true,
  failedCount: 3,
  previousFailedCount: 3,
  lastFailedAt: ago(100),
  lastArchivedAt: ago(4),
  walBytes: 100e6,
  lastDumpAt: ago(60),
  lastBaseAt: ago(60 * 24),
  lastSampleAt: ago(1),
  disk: { usedBytes: 40, totalBytes: 100 },
  oom: null,
  samples: [],
  ...over,
});
const keys = (f: Partial<Facts>) => evaluate(healthy(f)).map((a) => a.key);
const memory = (ratios: number[]) =>
  ratios.map((r, i) => ({
    service: 'web',
    sampledAt: ago(i),
    memBytes: r * 1000,
    memLimitBytes: 1000,
  }));

describe('evaluate', () => {
  it('is quiet when everything is fine, including an old failure that has since recovered', () => {
    expect(keys({})).toEqual([]);
  });

  it('alerts on any increase in failed_count, and while archiving keeps failing', () => {
    expect(keys({ failedCount: 4 })).toEqual(['wal.failed']);
    expect(keys({ lastFailedAt: ago(1), lastArchivedAt: ago(20) })).toEqual(['wal.failed']);
  });

  it('re-baselines when the statistics were reset, and ignores a database that does not archive', () => {
    expect(keys({ failedCount: 0 })).toEqual([]);
    expect(
      keys({ archiving: false, failedCount: 9, lastArchivedAt: null, lastFailedAt: ago(1) }),
    ).toEqual([]);
  });

  it('alerts on WAL size, WAL, dump, base and sampler staleness', () => {
    expect(
      keys({
        walBytes: 1.6 * 2 ** 30,
        lastArchivedAt: ago(31),
        lastDumpAt: ago(27 * 60),
        lastBaseAt: ago(9 * 24 * 60),
        lastSampleAt: ago(6),
      }),
    ).toEqual(['wal.size', 'wal.stale', 'backup.dump', 'backup.base', 'host.sample']);
  });

  it('gives a new installation time before calling a backup missing', () => {
    const never = { lastDumpAt: null, lastBaseAt: null };
    expect(keys({ ...never, since: ago(60) })).toEqual([]);
    expect(keys({ ...never, since: ago(27 * 60) })).toEqual(['backup.dump']);
  });

  it('uses the PRD disk thresholds', () => {
    expect(keys({ disk: { usedBytes: 70, totalBytes: 100 } })).toEqual(['disk.warn']);
    expect(keys({ disk: { usedBytes: 85, totalBytes: 100 } })).toEqual(['disk.critical']);
  });

  it('alerts on memory only after five minutes above 90%', () => {
    expect(keys({ samples: memory([0.95, 0.95, 0.95, 0.95]) })).toEqual([]);
    expect(keys({ samples: memory([0.95, 0.95, 0.5, 0.95, 0.95]) })).toEqual([]);
    expect(keys({ samples: memory([0.91, 0.95, 0.99, 0.95, 0.92]) })).toEqual(['memory.web']);
  });

  it('reports an OOM kill once per event', () => {
    const at = ago(2);
    expect(keys({ oom: { at, container: 'hsc-web-1' } })).toEqual([`oom.${at.getTime()}`]);
    expect(keys({ oom: { at: ago(61), container: 'hsc-web-1' } })).toEqual([]);
  });
});

describe('plan', () => {
  const alert = { key: 'disk.warn', message: 'Disk is 72% full.' };

  it('sends on activation, reminds hourly, then reports recovery', () => {
    const t = now.getTime();
    expect(plan([alert], {}, now)).toEqual([{ key: alert.key, text: alert.message, sentAt: t }]);
    expect(plan([alert], { 'disk.warn': t - 60_000 }, now)).toEqual([]);
    expect(plan([alert], { 'disk.warn': t - REMINDER_MS }, now)[0]?.text).toMatch(/^Still active/);
    expect(plan([], { 'disk.warn': t }, now)).toEqual([
      { key: 'disk.warn', text: 'Resolved: disk.warn', sentAt: null },
    ]);
  });

  it('never repeats or "resolves" an OOM event', () => {
    const old = now.getTime() - REMINDER_MS * 2;
    expect(plan([{ key: 'oom.1', message: 'OOM' }], { 'oom.1': old }, now)).toEqual([]);
    expect(plan([], { 'oom.1': old }, now)).toEqual([{ key: 'oom.1', text: '', sentAt: null }]);
  });
});

describe('createTelegramNotify', () => {
  it('posts to the bot and never reports the token on failure', async () => {
    const reasons: string[] = [];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockRejectedValueOnce(new TypeError('fetch failed: https://x/botSECRET/sendMessage'));
    vi.stubGlobal('fetch', fetchMock);
    const notify = createTelegramNotify({
      apiBase: 'https://x',
      token: 'SECRET',
      chatId: '42',
      onFailure: (r) => reasons.push(r),
    });
    expect(await notify('hello')).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://x/botSECRET/sendMessage');
    expect(await notify('hello')).toBe(false);
    expect(await notify('hello')).toBe(false);
    expect(reasons).toEqual(['HTTP 401', 'TypeError']);
    vi.unstubAllGlobals();
  });
});
