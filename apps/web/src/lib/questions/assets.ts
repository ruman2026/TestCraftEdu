import type { AssetRef, QuestionContent } from '@hsc/content-format';
import type { Tx } from '@/lib/academic/nodes';
import { ORIGINALS_PREFIX } from '@/lib/imports/asset-store';

/** Public URL of a stored media file. The R2 custom domain is configured at deploy time (PRD D.3.5). */
export type AssetUrl = (r2Key: string) => string;
export const defaultAssetUrl: AssetUrl = (r2Key) => `/${r2Key}`; // keys start with `media/`

/** Every rich-text field of a version's content, as (path-free) strings. */
export function richFieldsOf(c: QuestionContent): string[] {
  if (c.type === 'MCQ') {
    return [
      c.stem,
      ...c.options.map((o) => o.text),
      c.explanation?.concept ?? '',
      c.explanation?.reasoning ?? '',
      c.explanation?.misconception ?? '',
      ...(c.optionNotes ?? []).map((n) => n.note),
    ];
  }
  return [c.stem, ...c.subQuestions.flatMap((s) => [s.prompt, s.answer?.text ?? ''])];
}

const ASSET_REF = /!\[[^\]]*\]\(asset:([^)\s]+)\)/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Asset ids referenced as `![alt](asset:<id>)` anywhere in the given texts. */
export function collectAssetIds(texts: readonly string[]): string[] {
  const ids = new Set<string>();
  for (const t of texts)
    for (const m of t.matchAll(ASSET_REF)) if (m[1] && UUID.test(m[1])) ids.add(m[1]);
  return [...ids];
}

/**
 * Load the referenced MediaAsset rows once (in the caller's transaction) and return the synchronous
 * resolver `prepareQuestionVersion` needs. Unknown ids resolve to null and become ASSET_MISSING issues.
 */
export async function loadAssetResolver(
  tx: Tx,
  texts: readonly string[],
  assetUrl: AssetUrl = defaultAssetUrl,
): Promise<(ref: string) => AssetRef | null> {
  const ids = collectAssetIds(texts);
  const rows =
    ids.length === 0
      ? []
      : await tx.mediaAsset.findMany({
          // Archived source files are never served, so content cannot reference them.
          where: { id: { in: ids }, NOT: { r2Key: { startsWith: ORIGINALS_PREFIX } } },
          select: {
            id: true,
            sha256: true,
            r2Key: true,
            widthPx: true,
            heightPx: true,
            altTextBn: true,
          },
        });
  const byId = new Map(
    rows.map((r): [string, AssetRef] => [
      r.id,
      {
        id: r.id,
        sha256: r.sha256,
        url: assetUrl(r.r2Key),
        widthPx: r.widthPx,
        heightPx: r.heightPx,
        altText: r.altTextBn,
      },
    ]),
  );
  return (ref) => byId.get(ref) ?? null;
}
