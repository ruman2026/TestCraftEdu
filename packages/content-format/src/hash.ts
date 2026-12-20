import { createHash } from 'node:crypto';
import { normalizeForHash } from './normalize';

/**
 * Bump only with a migration plan: a changed canonical form changes every `versionHash`, so every
 * UPSERT re-import would create `NEW_VERSION` (PRD E.7/E.8). A golden test freezes the current value.
 */
export const HASH_FORMAT_VERSION = 1;

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** Canonical JSON: keys sorted recursively, no whitespace, UTF-8. `undefined` properties are dropped. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean')
    return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('canonicalJson: non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  throw new Error(`canonicalJson: unsupported ${typeof value}`);
}

/** Decimal as a fixed two-place string (`1` → `"1.00"`), so `1`, `1.0` and `"1.00"` hash alike. */
export function fixed2(n: number | string): string {
  const x = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(x)) throw new Error('fixed2: not a number');
  return x.toFixed(2);
}

export interface HashableOption {
  text: string;
}

/**
 * `duplicateHash` input for an MCQ: stem + sorted options. Ignores key, explanation and marks (E.7).
 * Deviation from E.7 (P1-S6, founder-approved): a passage member also hashes its stimulus `contentHash`,
 * so two generic stems ("what happens to Kc?") under different passages are not the same question.
 * The `stimulus` key is added only when present, so non-passage hashes are unchanged.
 */
export function duplicateHashMcq(
  stem: string,
  options: readonly HashableOption[],
  stimulusContentHash?: string | null,
): string {
  return sha256Hex(
    canonicalJson({
      h: HASH_FORMAT_VERSION,
      stem: normalizeForHash(stem),
      options: options.map((o) => normalizeForHash(o.text)).sort(),
      ...(stimulusContentHash ? { stimulus: stimulusContentHash } : {}),
    }),
  );
}

/** `duplicateHash` input for a CQ: stem + prompts in order. */
export function duplicateHashCq(stem: string, prompts: readonly string[]): string {
  return sha256Hex(
    canonicalJson({
      h: HASH_FORMAT_VERSION,
      stem: normalizeForHash(stem),
      prompts: prompts.map((p) => normalizeForHash(p)),
    }),
  );
}
