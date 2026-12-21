/** Asset keys are `import/<sha256>.<ext>` (asset-store.ts `assetKey`): nothing else is ever served. */
export const MEDIA_KEY_PATTERN = /^import\/[0-9a-f]{64}\.(png|jpe?g|webp|svg)$/;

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
