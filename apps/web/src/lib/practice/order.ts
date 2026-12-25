// Practice session order (PRD C.4, D.3.8): unseen first, then previously wrong, then the rest, seeded-random within
// each group. A passage (StimulusGroup) is one unit: its members are picked together and stay in stimulusOrder, never
// split across the size limit. The database ranks and shuffles (see session.ts); this pure step cuts the session.

export interface PoolRow {
  id: string;
  /** The StimulusGroup id for a passage member, else the question's own id. */
  unitKey: string;
  stimulusOrder: number | null;
}

/**
 * Rows arrive in session order with each unit's rows contiguous. `truncated`: the pool query hit its row limit, so
 * the last unit may be incomplete and is dropped. Units are taken in order while they fit; a unit larger than the
 * whole session is taken only as the first unit (so a long passage still opens a session rather than vanishing).
 */
export function pickSession(rows: readonly PoolRow[], size: number, truncated: boolean): string[] {
  const units: PoolRow[][] = [];
  for (const r of rows) {
    const last = units[units.length - 1];
    if (last && last[0]?.unitKey === r.unitKey) last.push(r);
    else units.push([r]);
  }
  if (truncated) units.pop();
  const out: string[] = [];
  for (const u of units) {
    if (out.length >= size) break;
    if (out.length > 0 && out.length + u.length > size) continue;
    const members = [...u].sort(
      (a, b) =>
        (a.stimulusOrder ?? 0) - (b.stimulusOrder ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    out.push(...members.map((m) => m.id));
  }
  return out;
}

/** A short random seed for a new session (base36). */
export function newSeed(rand: () => number = Math.random): string {
  return Math.floor(rand() * 36 ** 8)
    .toString(36)
    .padStart(8, '0');
}
