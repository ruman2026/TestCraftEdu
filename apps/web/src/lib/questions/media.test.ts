import { describe, expect, it } from 'vitest';
import { MEDIA_KEY_PATTERN, mediaContentType } from './media';

const sha = 'a'.repeat(64);

describe('media keys', () => {
  it('accepts only content-addressed import keys', () => {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg'])
      expect(MEDIA_KEY_PATTERN.test(`import/${sha}.${ext}`), ext).toBe(true);
  });

  it('rejects traversal, other folders, short hashes and other extensions', () => {
    for (const bad of [
      `import/../${sha}.png`,
      `../import/${sha}.png`,
      `other/${sha}.png`,
      `import/${sha.slice(1)}.png`,
      `import/${sha}.html`,
      `import/${sha}.png/x`,
      `import/${sha.toUpperCase()}.png`,
      '',
    ])
      expect(MEDIA_KEY_PATTERN.test(bad), bad).toBe(false);
  });

  it('maps extensions to image types', () => {
    expect(mediaContentType(`import/${sha}.webp`)).toBe('image/webp');
    expect(mediaContentType(`import/${sha}.svg`)).toBe('image/svg+xml');
  });
});
