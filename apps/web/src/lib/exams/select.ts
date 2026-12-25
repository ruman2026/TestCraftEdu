// Custom exam question selection (PRD G.10, D.3.8). Pure: the database ranks and shuffles the pool (see create.ts);
// this step cuts it to the requested count.
//
// - A passage block (StimulusGroup) is taken whole or not at all, members in `stimulusOrder`.
// - A block that would overshoot the requested count is skipped in favour of other blocks or single questions; if the
//   count still cannot be met, a block may overshoot by at most 2 so it stays intact (shown as "২৬টি প্রশ্ন").
// - A question that is an EXACT_REPEAT of a family member already in the exam is never added. Other members of an
//   already used family are avoided too, unless the pool is too small without them.

export const EXAM_OVERSHOOT_MAX = 2;

export interface Candidate {
  id: string;
  /** The StimulusGroup id for a passage member, else the question's own id. */
  unitKey: string;
  stimulusOrder: number | null;
  familyId: string | null;
  exactRepeat: boolean;
}

export interface Selection {
  ids: string[];
  /** True when a block pushed the count above the request (by at most EXAM_OVERSHOOT_MAX). */
  overshot: boolean;
}

/** Candidates arrive in random order with each unit's rows contiguous. */
export function selectForExam(candidates: readonly Candidate[], target: number): Selection {
  const units: Candidate[][] = [];
  for (const c of candidates) {
    const last = units[units.length - 1];
    if (last && last[0]?.unitKey === c.unitKey) last.push(c);
    else units.push([c]);
  }
  for (const u of units)
    u.sort(
      (a, b) =>
        (a.stimulusOrder ?? 0) - (b.stimulusOrder ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );

  const taken = new Set<number>();
  const families = new Set<string>();
  const ids: string[] = [];

  const admissible = (u: Candidate[], avoidFamilies: boolean): boolean =>
    u.every((m) => {
      if (m.familyId === null || !families.has(m.familyId)) return true;
      return !(m.exactRepeat || avoidFamilies);
    });

  const take = (index: number, u: Candidate[]): void => {
    taken.add(index);
    for (const m of u) {
      ids.push(m.id);
      if (m.familyId) families.add(m.familyId);
    }
  };

  // Pass 1: whole units that fit, one member per family.
  units.forEach((u, i) => {
    if (ids.length >= target) return;
    if (ids.length + u.length <= target && admissible(u, true)) take(i, u);
  });
  // Pass 2: the pool was too small without repeated families; relax everything except EXACT_REPEAT.
  units.forEach((u, i) => {
    if (ids.length >= target || taken.has(i)) return;
    if (ids.length + u.length <= target && admissible(u, false)) take(i, u);
  });
  // Pass 3: a block may overshoot by at most two to stay intact.
  let overshot = false;
  units.forEach((u, i) => {
    if (ids.length >= target || taken.has(i)) return;
    if (
      u.length > 1 &&
      ids.length + u.length <= target + EXAM_OVERSHOOT_MAX &&
      admissible(u, false)
    ) {
      take(i, u);
      overshot = ids.length > target;
    }
  });
  return { ids, overshot };
}
