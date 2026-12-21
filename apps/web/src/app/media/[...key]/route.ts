import { requireApiAccess } from '@/lib/auth/guards';
import { getAssetStore } from '@/lib/imports/asset-store';
import { MEDIA_KEY_PATTERN, mediaContentType } from '@/lib/questions/media';

export const dynamic = 'force-dynamic';

/**
 * Serves question images (`/media/<2 hex>/<sha256>.<ext>`, the URL stored in question HTML) from the asset
 * store (R2 in production). Phase 1 has no public question pages, so only staff who may open the question
 * screens can read them; public delivery through Cloudflare (PRD D.3.5) comes with Phase 2. Content-addressed
 * (the key is the sha256), so a response never changes and is cached for a year (private: behind the session).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const gate = await requireApiAccess('question.edit');
  if (!gate.ok) return gate.response;

  const key = `media/${(await ctx.params).key.join('/')}`;
  if (!MEDIA_KEY_PATTERN.test(key)) return new Response(null, { status: 404 });
  const bytes = await getAssetStore().get(key);
  if (!bytes) return new Response(null, { status: 404 });

  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': mediaContentType(key),
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      // An SVG opened directly can never run script or load anything (it is also sanitised at export).
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}
