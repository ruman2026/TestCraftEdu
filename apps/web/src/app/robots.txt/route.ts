import { getEnv } from '@/lib/env';
import { robotsTxt } from '@/lib/sitemap';

// robots.txt (PRD K.7): search, dashboard, exams, admin, teacher and the API are not indexed. Per request so the
// sitemap line uses the runtime origin (the image build has no environment); cached a day by the CDN.
export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(robotsTxt(getEnv().BETTER_AUTH_URL), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400',
    },
  });
}
