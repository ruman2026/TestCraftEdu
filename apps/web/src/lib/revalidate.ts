import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

// On-demand ISR revalidation (PRD K.7: "revalidate 1 hour; on-demand revalidation after publish"). Publishing happens
// in the worker (import commit/rollback), where Next's cache API cannot run, so the worker POSTs here with a shared
// secret. A machine endpoint: no user session, so the shared secret is its authorization (checked in constant time,
// before the body is read). Pure over its dependencies so the tests drive it without Next or the network.

/** What to refresh: everything (an import touches many pages), or up to 100 public page paths. */
export const revalidateBodySchema = z.union([
  z.object({ scope: z.literal('all') }).strict(),
  z
    .object({
      paths: z
        .array(z.string().regex(/^\/(?:(?:q|board|hsc|about)(?:\/[A-Za-z0-9-]{1,64}){0,5})?$/))
        .min(1)
        .max(100),
    })
    .strict(),
]);
export type RevalidateBody = z.infer<typeof revalidateBodySchema>;

const digest = (s: string) => createHash('sha256').update(s).digest();

/** `Authorization: Bearer <secret>`, compared in constant time (hashes have equal length). */
export function secretMatches(header: string | null, secret: string): boolean {
  const m = /^Bearer (.+)$/.exec(header ?? '');
  if (!m?.[1]) return false;
  return timingSafeEqual(digest(m[1]), digest(secret));
}

export type PurgeResult = 'skipped' | 'purged' | 'failed';

export interface CloudflareConfig {
  zoneId: string;
  token: string;
}

/**
 * Optional Cloudflare purge after the ISR cache is marked stale. Without a zone and token it is a clean no-op
 * ('skipped'). `all` purges the zone; paths purge their absolute URLs, 30 per call (the API limit).
 */
export async function cloudflarePurge(
  cf: CloudflareConfig | null,
  body: RevalidateBody,
  origin: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PurgeResult> {
  if (!cf) return 'skipped';
  const url = `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cf.zoneId)}/purge_cache`;
  const send = async (payload: unknown) => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cf.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  };
  try {
    if ('scope' in body) return (await send({ purge_everything: true })) ? 'purged' : 'failed';
    const files = body.paths.map((p) => new URL(p, origin).toString());
    for (let i = 0; i < files.length; i += 30)
      if (!(await send({ files: files.slice(i, i + 30) }))) return 'failed';
    return 'purged';
  } catch {
    return 'failed';
  }
}

export interface RevalidateDeps {
  /** Unset = the endpoint is off. */
  secret: string | undefined;
  origin: string;
  cloudflare: CloudflareConfig | null;
  /** next/cache revalidatePath. */
  revalidatePath: (path: string, type?: 'layout' | 'page') => void;
  fetchImpl?: typeof fetch;
  log: {
    info: (msg: string, f?: Record<string, unknown>) => void;
    error: (msg: string, f?: Record<string, unknown>) => void;
  };
}

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const json = (status: number, body: unknown) => Response.json(body, { status, headers: NO_STORE });

/** POST /api/internal/revalidate. 404 when off, 401 on a missing or wrong secret, 400 on a bad body. */
export async function handleRevalidate(req: Request, deps: RevalidateDeps): Promise<Response> {
  if (!deps.secret) return json(404, { code: 'NOT_FOUND' });
  if (!secretMatches(req.headers.get('authorization'), deps.secret))
    return json(401, { code: 'UNAUTHORIZED' });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json(400, { code: 'BAD_REQUEST' });
  }
  const body = revalidateBodySchema.safeParse(raw);
  if (!body.success) return json(400, { code: 'BAD_REQUEST' });

  if ('scope' in body.data) deps.revalidatePath('/', 'layout');
  else for (const p of body.data.paths) deps.revalidatePath(p, 'page');
  const purge = await cloudflarePurge(deps.cloudflare, body.data, deps.origin, deps.fetchImpl);
  const count = 'scope' in body.data ? 'all' : body.data.paths.length;
  if (purge === 'failed') deps.log.error('cache.purge_failed', { count });
  deps.log.info('cache.revalidated', { count, purge });
  return json(200, { ok: true, purge });
}
