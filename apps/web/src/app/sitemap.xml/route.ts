import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { sitemapFiles, sitemapIndexXml } from '@/lib/sitemap';

export const runtime = 'nodejs';
// Per request (never built at image build, which has no database), cached one day by the CDN: PRD K.7's nightly
// regeneration. The index lists pages.xml and per-subject files (max 10,000 URLs each).
export const dynamic = 'force-dynamic';

export async function GET() {
  const files = await sitemapFiles(getPrisma()); // authorizes (public: guests allowed) before any data access
  if (!files) return new Response('Not found', { status: 404 });
  return new Response(sitemapIndexXml(getEnv().BETTER_AUTH_URL, files), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=3600',
    },
  });
}
