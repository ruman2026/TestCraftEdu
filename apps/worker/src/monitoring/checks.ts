/** Alert conditions (PRD M.10, M.12). Pure: the monitor gathers the facts, this decides. */
export interface Facts {
  now: Date;
  /** When this database was first monitored: the age of anything never recorded. */
  since: Date;
  archiving: boolean;
  failedCount: number;
  previousFailedCount: number | null;
  lastFailedAt: Date | null;
  lastArchivedAt: Date | null;
  walBytes: number;
  lastDumpAt: Date | null;
  lastBaseAt: Date | null;
  lastSampleAt: Date | null;
  disk: { usedBytes: number; totalBytes: number } | null;
  oom: { at: Date; container: string } | null;
  /** 1-minute samples of the last 6 minutes. */
  samples: Array<{ service: string; sampledAt: Date; memBytes: number; memLimitBytes: number }>;
}

export interface Alert {
  key: string;
  message: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const LIMITS = {
  walBytes: 1.5 * 2 ** 30,
  walPushMs: 30 * MINUTE,
  dumpMs: 26 * HOUR,
  baseMs: 8 * 24 * HOUR,
  sampleMs: 5 * MINUTE,
  memoryRatio: 0.9,
  memoryMs: 5 * MINUTE,
  oomMs: HOUR,
  diskWarn: 0.7,
  diskCritical: 0.85,
} as const;

export function evaluate(f: Facts): Alert[] {
  const out: Alert[] = [];
  const add = (key: string, message: string) => out.push({ key, message });
  const age = (d: Date | null) => f.now.getTime() - (d ?? f.since).getTime();

  const increased = f.previousFailedCount !== null && f.failedCount > f.previousFailedCount;
  const stillFailing =
    f.lastFailedAt !== null && (!f.lastArchivedAt || f.lastFailedAt > f.lastArchivedAt);
  if (f.archiving && (increased || stillFailing)) {
    add('wal.failed', `WAL archiving is failing (failed_count ${f.failedCount}).`);
  }
  if (f.walBytes > LIMITS.walBytes) {
    add('wal.size', `pg_wal is ${(f.walBytes / 2 ** 30).toFixed(1)} GB (limit 1.5 GB).`);
  }
  if (f.archiving && age(f.lastArchivedAt) > LIMITS.walPushMs) {
    add('wal.stale', 'No WAL segment has been archived for over 30 minutes.');
  }
  if (age(f.lastDumpAt) > LIMITS.dumpMs) {
    add('backup.dump', 'No successful logical dump for over 26 hours.');
  }
  if (age(f.lastBaseAt) > LIMITS.baseMs) {
    add('backup.base', 'No successful base backup for over 8 days.');
  }
  if (age(f.lastSampleAt) > LIMITS.sampleMs) {
    add('host.sample', 'No resource sample from the host for over 5 minutes.');
  }
  if (f.disk) {
    const ratio = f.disk.usedBytes / f.disk.totalBytes;
    const percent = Math.round(ratio * 100);
    if (ratio >= LIMITS.diskCritical) add('disk.critical', `Disk is ${percent}% full (critical).`);
    else if (ratio >= LIMITS.diskWarn) add('disk.warn', `Disk is ${percent}% full.`);
  }
  if (f.oom && age(f.oom.at) <= LIMITS.oomMs) {
    add(`oom.${f.oom.at.getTime()}`, `OOM kill in ${f.oom.container}.`);
  }

  // Over 90% for 5 minutes: at least 5 samples in the window and every one of them over.
  const byService = new Map<string, Facts['samples']>();
  for (const s of f.samples) {
    if (f.now.getTime() - s.sampledAt.getTime() > LIMITS.memoryMs + MINUTE / 2) continue;
    byService.set(s.service, [...(byService.get(s.service) ?? []), s]);
  }
  for (const [service, list] of byService) {
    if (list.length >= 5 && list.every((s) => s.memBytes > s.memLimitBytes * LIMITS.memoryRatio)) {
      add(`memory.${service}`, `${service} has used over 90% of its memory limit for 5 minutes.`);
    }
  }
  return out;
}

export const REMINDER_MS = HOUR;

export interface Outgoing {
  key: string;
  text: string;
  /** New state for this key if the send succeeds; null removes it. */
  sentAt: number | null;
}

/**
 * Sends on a change of state plus an hourly reminder, so a condition checked every minute does not
 * send 60 messages an hour. OOM events are one-off, so they never announce "resolved".
 */
export function plan(alerts: Alert[], sent: Record<string, number>, now: Date): Outgoing[] {
  const out: Outgoing[] = [];
  const active = new Set(alerts.map((a) => a.key));
  for (const a of alerts) {
    const last = sent[a.key];
    if (last === undefined) out.push({ key: a.key, text: a.message, sentAt: now.getTime() });
    else if (!a.key.startsWith('oom.') && now.getTime() - last >= REMINDER_MS) {
      out.push({ key: a.key, text: `Still active: ${a.message}`, sentAt: now.getTime() });
    }
  }
  for (const key of Object.keys(sent)) {
    if (active.has(key)) continue;
    out.push({ key, text: key.startsWith('oom.') ? '' : `Resolved: ${key}`, sentAt: null });
  }
  return out;
}
