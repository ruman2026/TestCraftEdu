/**
 * The line protocol the host scripts pipe into `ingest.js` (infra/host/*.sh, DEPLOYMENT §7):
 *   STAT <docker stats --format '{{json .}}'>
 *   DISK <usedBytes> <totalBytes>
 *   OOM <unixSeconds> <containerName>
 *   BACKUP <dump|base> ok
 * Unknown or malformed lines are counted, never thrown: one bad line must not lose a minute of data.
 */
export interface ContainerSample {
  service: string;
  cpuPercent: number;
  memBytes: number;
  memLimitBytes: number;
}

export interface HostInput {
  samples: ContainerSample[];
  disk: { usedBytes: number; totalBytes: number } | null;
  ooms: Array<{ atSeconds: number; container: string }>;
  backups: Array<'dump' | 'base'>;
  rejected: number;
}

const UNITS: Record<string, number> = {
  B: 1,
  kB: 1e3,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  KiB: 2 ** 10,
  MiB: 2 ** 20,
  GiB: 2 ** 30,
};

function parseBytes(text: string): number | null {
  const m = /^([0-9.]+)\s*([A-Za-z]+)$/.exec(text.trim());
  const unit = m ? UNITS[m[2] ?? ''] : undefined;
  const n = m ? Number(m[1]) : NaN;
  return unit !== undefined && Number.isFinite(n) ? Math.round(n * unit) : null;
}

/** `hsc-web-1` and `hsc-backup-run-1a2b` are services `web` and `backup`. */
function serviceName(container: string): string {
  return /^[^-_]+[-_]([a-z0-9]+(?:-worker)?)(?:[-_].*)?$/.exec(container)?.[1] ?? container;
}

function parseStat(json: string): ContainerSample | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { Name, CPUPerc, MemUsage } = raw as Record<string, unknown>;
  if (typeof Name !== 'string' || typeof CPUPerc !== 'string' || typeof MemUsage !== 'string') {
    return null;
  }
  const [used, limit] = MemUsage.split('/');
  const memBytes = parseBytes(used ?? '');
  const memLimitBytes = parseBytes(limit ?? '');
  const cpuPercent = Number(CPUPerc.replace('%', ''));
  if (memBytes === null || !memLimitBytes || !Number.isFinite(cpuPercent)) return null;
  return { service: serviceName(Name), cpuPercent, memBytes, memLimitBytes };
}

export function parseHostInput(text: string): HostInput {
  const out: HostInput = { samples: [], disk: null, ooms: [], backups: [], rejected: 0 };
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const space = line.indexOf(' ');
    const kind = line.slice(0, space);
    const rest = line.slice(space + 1).trim();
    const [a = '', b = ''] = rest.split(/\s+/);
    if (kind === 'STAT') {
      const sample = parseStat(rest);
      if (sample) out.samples.push(sample);
      else out.rejected++;
    } else if (kind === 'DISK' && /^\d+$/.test(a) && /^[1-9]\d*$/.test(b)) {
      out.disk = { usedBytes: Number(a), totalBytes: Number(b) };
    } else if (kind === 'OOM' && /^\d+$/.test(a) && b) {
      out.ooms.push({ atSeconds: Number(a), container: b });
    } else if (kind === 'BACKUP' && (a === 'dump' || a === 'base') && b === 'ok') {
      out.backups.push(a);
    } else {
      out.rejected++;
    }
  }
  return out;
}
