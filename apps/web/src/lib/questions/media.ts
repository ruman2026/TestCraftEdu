/** Only library keys (asset-store.ts `libraryKey`) are served: never staging or originals. */
export const MEDIA_KEY_PATTERN = /^media\/([0-9a-f]{2})\/\1[0-9a-f]{62}\.(png|jpe?g|webp|svg)$/;

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

export function mediaContentType(key: string): string {
  return TYPES[key.slice(key.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
}
