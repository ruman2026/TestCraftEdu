import { describe, expect, it } from 'vitest';
import { isHumanClearedRed } from './triage';

describe('isHumanClearedRed', () => {
  const by = 'Reviewer';
  it('clears Red only for a named reviewer and UNBALANCED_EQUATION alone', () => {
    expect(
      isHumanClearedRed({
        status: 'RED',
        codes: ['UNBALANCED_EQUATION', 'NOT_SOLVED'],
        humanCheckedBy: by,
      }),
    ).toBe(true);
  });
  it('stays blocked without a reviewer', () => {
    expect(isHumanClearedRed({ status: 'RED', codes: ['UNBALANCED_EQUATION'] })).toBe(false);
    expect(
      isHumanClearedRed({ status: 'RED', codes: ['UNBALANCED_EQUATION'], humanCheckedBy: ' ' }),
    ).toBe(false);
  });
  it.each([
    'KEY_MISMATCH',
    'KATEX_PARSE',
    'MHCHEM_PARSE',
    'BIJOY_DETECTED',
    'ASSET_MISSING',
    'OPTION_DUPLICATE',
  ])('stays blocked when %s is also present', (code) => {
    expect(
      isHumanClearedRed({
        status: 'RED',
        codes: ['UNBALANCED_EQUATION', code],
        humanCheckedBy: by,
      }),
    ).toBe(false);
  });
  it('is false for a non-Red record and for Red with no Red codes', () => {
    expect(isHumanClearedRed({ status: 'GREEN', humanCheckedBy: by })).toBe(false);
    expect(isHumanClearedRed({ status: 'RED', codes: [], humanCheckedBy: by })).toBe(false);
  });
});
