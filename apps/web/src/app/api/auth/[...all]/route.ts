import { toNextJsHandler } from 'better-auth/next-js';
import { getAuthGuard } from '@/lib/auth/guard-instance';
import { getAuth } from '@/lib/auth/instance';

export const dynamic = 'force-dynamic';

const handler = () => toNextJsHandler(getAuth());

export async function GET(req: Request): Promise<Response> {
  return handler().GET(req);
}

export async function POST(req: Request): Promise<Response> {
  const blocked = await getAuthGuard()(req); // 429 before Better Auth sees the request
  return blocked ?? handler().POST(req);
}
