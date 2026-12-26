import { describe, expect, it } from 'vitest';
import { PREVIEW_MIN_ITEMS, effectivePercent, previewKeep } from './preview';

// P2-S10a: how many of a chapter's questions the free preview opens. The rule: max(3, ceil(total * percent / 100)),
// capped at the total, everything at 100%, nothing for an empty chapter.
describe('previewKeep', () => {
  it('is max(3, ceil(total * pct / 100))', () => {
    expect(previewKeep(100, 30)).toBe(30);
    expect(previewKeep(10, 30)).toBe(3);
    expect(previewKeep(7, 30)).toBe(3); // ceil(2.1) = 3
    expect(previewKeep(11, 30)).toBe(4); // ceil(3.3) = 4: always rounds up
    expect(previewKeep(23, 50)).toBe(12);
    expect(previewKeep(1000, 1)).toBe(10);
  });

  it('never opens fewer than three while there are three to open, and never more than there are', () => {
    expect(PREVIEW_MIN_ITEMS).toBe(3);
    expect(previewKeep(50, 0)).toBe(3); // 0% still shows the minimum: the page must not look empty to search engines
    expect(previewKeep(2, 0)).toBe(2);
    expect(previewKeep(1, 30)).toBe(1);
    expect(previewKeep(0, 30)).toBe(0);
  });

  it('100% (or more) opens the whole chapter', () => {
    expect(previewKeep(57, 100)).toBe(57);
    expect(previewKeep(57, 150)).toBe(57);
  });
});

describe('effectivePercent', () => {
  it('uses the chapter own value, even 0, else the platform default', () => {
    expect(effectivePercent(40, 30)).toBe(40);
    expect(effectivePercent(0, 30)).toBe(0);
    expect(effectivePercent(100, 30)).toBe(100);
    expect(effectivePercent(null, 30)).toBe(30);
    expect(effectivePercent(undefined, 55)).toBe(55);
  });
});
