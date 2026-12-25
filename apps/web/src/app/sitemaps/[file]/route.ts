import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { sitemapFileUrls, urlsetXml } from '@/lib/sitemap';

export const runtime = 'nodejs';
// One sitemap file of the index (PRD K.7): `pages.xml`, `<subject>.xml` or `<subject>-q<n>.xml`. Per request, cached
// one day by the CDN. URLs only (no stems, options or answers); examOnly and sample questions are never listed.
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const urls = await sitemapFileUrls(getPrisma(), file); // authorizes, then validates the file name
  if (!urls)
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(urlsetXml(getEnv().BETTER_AUTH_URL, urls), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=3600',
    },
  });
}
