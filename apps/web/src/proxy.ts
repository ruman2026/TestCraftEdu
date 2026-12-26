import { NextResponse, type NextRequest } from 'next/server';
import { isScraperUserAgent } from '@/lib/antibot/ua-guard';

/**
 * Two stateless jobs, neither of which is an access decision (every route still authorizes on the server):
 * - `/admin` and `/me`: pass the request path to server components (as a request header) so the 403 page can say which
 *   role a staff screen needs.
 * - public and student `/api/*` (P2-S10a, PRD L.4/L.5): refuse obvious headless and scripted clients (no User-Agent, or one
 *   that names its library) before any route code or database work runs. Auth, admin, internal and health routes are
 *   not matched (see the matcher). The proxy runs in its own module context, so it must not hold state.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/')) {
    if (isScraperUserAgent(request.headers.get('user-agent'))) {
      return NextResponse.json(
        { code: 'CLIENT_NOT_ALLOWED' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  headers.set('x-pathname', pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/admin/:path*', '/me/:path*', '/api/((?!admin/|internal/|health|auth/).*)'],
};
