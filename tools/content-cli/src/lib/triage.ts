/** Triage codes and the F.4 RED set. Deterministic commands own some codes; `compare` (Step 2) owns the rest. */
export const RED_CODES: ReadonlySet<string> = new Set([
  'KEY_MISMATCH',
  'CALC_MISMATCH',
  'CQ_CALC_MISMATCH',
  'KATEX_PARSE',
  'MHCHEM_PARSE',
  'BIJOY_DETECTED',
  'ASSET_MISSING',
  'CQ_SUBQ_MISSING_ANSWER',
  'UNBALANCED_EQUATION',
  'OPTION_DUPLICATE',
]);

/** Codes owned by each deterministic command; a re-run replaces exactly its own. */
export const NORMALIZE_CODES: readonly string[] = ['BIJOY_DETECTED', 'LABEL_NORMALIZED'];
export const VALIDATE_CODES: readonly string[] = [
  'KATEX_PARSE',
  'MHCHEM_PARSE',
  'ASSET_MISSING',
  'OPTION_DUPLICATE',
  'CQ_SUBQ_MISSING_ANSWER',
];

export interface TriageBlock {
  status: 'GREEN' | 'YELLOW' | 'RED' | 'NOT_RUN';
  codes?: string[];
  [k: string]: unknown;
}

/** Replace the codes in `owned` on a record and recompute RED. Keeps every other triage field (human check, AI answer). */
export function setOwnedCodes(
  rec: Record<string, unknown>,
  owned: readonly string[],
  found: Iterable<string>,
): void {
  const prev = (rec['triage'] as TriageBlock | undefined) ?? { status: 'NOT_RUN' as const };
  const kept = (prev.codes ?? []).filter((c) => !owned.includes(c));
  const codes = [...new Set([...kept, ...found])];
  const anyRed = codes.some((c) => RED_CODES.has(c));
  const wasRed = prev.status === 'RED';
  const status = anyRed ? 'RED' : wasRed ? 'NOT_RUN' : prev.status;
  rec['triage'] = { ...prev, status, ...(codes.length ? { codes } : { codes: undefined }) };
  if (!codes.length) delete (rec['triage'] as TriageBlock).codes;
}

/**
 * Red codes a named reviewer may waive for export. The equation balancer cannot read organic shorthand
 * such as a lone `\ce{C=O}`, so it needs a person's call (PRD F.8). Every other Red code stays a hard stop.
 */
export const HUMAN_WAIVABLE_RED_CODES: ReadonlySet<string> = new Set(['UNBALANCED_EQUATION']);

/** True when a Red record may still be exported: someone is named as checker AND every Red code is waivable. */
export function isHumanClearedRed(t: {
  status?: string;
  codes?: string[];
  humanCheckedBy?: string | null;
}): boolean {
  if (t.status !== 'RED') return false;
  if (!t.humanCheckedBy || !t.humanCheckedBy.trim()) return false;
  const red = (t.codes ?? []).filter((c) => RED_CODES.has(c));
  return red.length > 0 && red.every((c) => HUMAN_WAIVABLE_RED_CODES.has(c));
}
