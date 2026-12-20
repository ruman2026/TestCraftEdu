import { canonicalJson, HASH_FORMAT_VERSION, sha256Hex } from './hash';
import { normalizeText } from './normalize';

/** StimulusGroup.contentHash (PRD D.3.8): SHA-256 of the normalized body and its sorted asset sha256 list. */
export function stimulusContentHash(body: string, assetSha256: readonly string[] = []): string {
  return sha256Hex(
    canonicalJson({
      h: HASH_FORMAT_VERSION,
      body: normalizeText(body),
      assets: [...new Set(assetSha256)].sort(),
    }),
  );
}
