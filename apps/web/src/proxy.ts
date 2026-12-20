import { NextResponse, type NextRequest } from 'next/server';

/**
 * Only passes the request path to server components (as a request header) so the 403 page can say
 * which role a staff screen needs. It makes no access decision: every route authorizes on the server.
 */
export function proxy(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.set('x-pathname', request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/admin/:path*', '/me/:path*'] };
