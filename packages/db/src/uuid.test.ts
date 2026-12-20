import { describe, expect, it } from 'vitest';
import { isUuidV7, uuidv7 } from './uuid';

describe('uuidv7 (PRD N.4.1 #11)', () => {
  it('has version nibble 7 and RFC variant', () => {
    for (let i = 0; i < 200; i++) {
      const id = uuidv7();
      expect(id[14]).toBe('7');
      expect('89ab').toContain(id[19]);
      expect(isUuidV7(id)).toBe(true);
    }
  });

  it('is time ordered', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a < b).toBe(true);
  });

  it('rejects other versions', () => {
    expect(isUuidV7('550e8400-e29b-41d4-a716-446655440000')).toBe(false);
  });
});
