import { describe, expect, it } from 'vitest';
import { parseHostInput } from './host-input';

const stat = (Name: string, MemUsage = '96MiB / 384MiB') =>
  `STAT ${JSON.stringify({ Name, CPUPerc: '1.50%', MemUsage, NetIO: '1kB / 2kB' })}`;

describe('parseHostInput', () => {
  it('reads docker stats lines and names the Compose service', () => {
    const r = parseHostInput(
      [stat('hsc-worker-1'), stat('hsc-db-1', '1.25GiB / 1.25GiB'), stat('hsc-pdf-worker-1')].join(
        '\n',
      ),
    );
    expect(r.samples.map((s) => s.service)).toEqual(['worker', 'db', 'pdf-worker']);
    expect(r.samples[0]).toEqual({
      service: 'worker',
      cpuPercent: 1.5,
      memBytes: 96 * 2 ** 20,
      memLimitBytes: 384 * 2 ** 20,
    });
    expect(r.samples[1]?.memBytes).toBe(1.25 * 2 ** 30);
    expect(r.rejected).toBe(0);
  });

  it('reads disk, OOM and backup lines', () => {
    const r = parseHostInput('DISK 100 200\nOOM 1766300000 hsc-web-1\nBACKUP dump ok\n');
    expect(r.disk).toEqual({ usedBytes: 100, totalBytes: 200 });
    expect(r.ooms).toEqual([{ atSeconds: 1766300000, container: 'hsc-web-1' }]);
    expect(r.backups).toEqual(['dump']);
  });

  it('counts bad lines and keeps the good ones', () => {
    const r = parseHostInput(
      [
        'STAT {not json',
        'DISK 1 0',
        'BACKUP dump failed',
        'nonsense',
        stat('hsc-web-1', '-- / --'),
        stat('hsc-web-1'),
      ].join('\n'),
    );
    expect(r.rejected).toBe(5);
    expect(r.samples).toHaveLength(1);
    expect(r.backups).toEqual([]);
  });
});
