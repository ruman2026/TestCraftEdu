import { describe, expect, it } from 'vitest';
import { libraryKey, stagingKey } from '@/lib/imports/asset-store';
import { MEDIA_KEY_PATTERN, mediaContentType } from './media';

const sha = 'a'.repeat(64);

describe('media keys', () => {
  it('serves exactly the library keys the store creates', () => {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg'])
      expect(MEDIA_KEY_PATTERN.test(libraryKey({ sha256: sha, ext })), ext).toBe(true);
    expect(libraryKey({ sha256: sha, ext: 'png' })).toBe(`media/aa/${sha}.png`);
    for (const hidden of [
      libraryKey({ sha256: sha, ext: 'png', original: true }),
      stagingKey('0190a000-0000-7000-8000-00000000000b', sha, 'png'),
    ])
      expect(MEDIA_KEY_PATTERN.test(hidden), hidden).toBe(false);
  });

  it('rejects traversal, other folders, short hashes and other extensions', () => {
    for (const bad of [
      `media/../${sha}.png`,
      `../media/aa/${sha}.png`,
      `other/aa/${sha}.png`,
      `media/bb/${sha}.png`,
      `media/aa/${sha.slice(1)}.png`,
      `media/aa/${sha}.html`,
      `media/aa/${sha}.png/x`,
      `media/aa/${sha.toUpperCase()}.png`,
      '',
    ])
      expect(MEDIA_KEY_PATTERN.test(bad), bad).toBe(false);
  });

  it('maps extensions to image types', () => {
    expect(mediaContentType(`media/aa/${sha}.webp`)).toBe('image/webp');
    expect(mediaContentType(`media/aa/${sha}.svg`)).toBe('image/svg+xml');
  });
});
