import { describe, expect, it, vi } from 'vitest';
import {
  cloudflarePurge,
  handleRevalidate,
  secretMatches,
  type RevalidateDeps,
} from './revalidate';

const SECRET = 's'.repeat(40);
const ORIGIN = 'https://example.test';

function deps(over: Partial<RevalidateDeps> = {}) {
  const revalidatePath = vi.fn();
  const log = { info: vi.fn(), error: vi.fn() };
  return {
    d: { secret: SECRET, origin: ORIGIN, cloudflare: null, revalidatePath, log, ...over },
    revalidatePath,
    log,
  };
}
const req = (body: unknown, auth: string | null = `Bearer ${SECRET}`) =>
  new Request('http://web:3000/api/internal/revalidate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('POST /api/internal/revalidate: authorization (shared secret)', () => {
  it('is off (404) when no secret is configured', async () => {
    const { d, revalidatePath } = deps({ secret: undefined });
    expect((await handleRevalidate(req({ scope: 'all' }), d)).status).toBe(404);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('401 for a missing, malformed or wrong secret, before the body is read', async () => {
    for (const auth of [null, SECRET, 'Bearer ', `Bearer ${SECRET}x`, `Basic ${SECRET}`]) {
      const { d, revalidatePath } = deps();
      const res = await handleRevalidate(req({ scope: 'all' }, auth), d);
      expect(res.status, String(auth)).toBe(401);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(revalidatePath).not.toHaveBeenCalled();
    }
  });

  it('constant-time comparison accepts only the exact secret', () => {
    expect(secretMatches(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(secretMatches(`Bearer ${SECRET.slice(1)}`, SECRET)).toBe(false);
    expect(secretMatches(null, SECRET)).toBe(false);
  });

  it('400 for a body that is not JSON or not the strict shape', async () => {
    for (const body of [
      'not json',
      {},
      { scope: 'some' },
      { scope: 'all', extra: 1 },
      { paths: [] },
      { paths: ['/admin'] },
      { paths: ['https://evil.test/q/X'] },
      { paths: ['/q/../admin'] },
      { paths: Array.from({ length: 101 }, () => '/') },
    ]) {
      const { d, revalidatePath } = deps();
      expect((await handleRevalidate(req(body), d)).status, JSON.stringify(body)).toBe(400);
      expect(revalidatePath).not.toHaveBeenCalled();
    }
  });
});

describe('revalidation and the optional Cloudflare purge', () => {
  it('scope all revalidates the whole tree; no Cloudflare config is a clean no-op', async () => {
    const { d, revalidatePath } = deps();
    const res = await handleRevalidate(req({ scope: 'all' }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, purge: 'skipped' });
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
  });

  it('paths revalidate each page and purge their absolute URLs in chunks of 30', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    const paths = Array.from({ length: 31 }, (_, i) => `/q/Q00000${String(i).padStart(2, '0')}`);
    const { d, revalidatePath } = deps({
      cloudflare: { zoneId: 'zone', token: 'tok' },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const res = await handleRevalidate(req({ paths }), d);
    expect(await res.json()).toEqual({ ok: true, purge: 'purged' });
    expect(revalidatePath).toHaveBeenCalledTimes(31);
    expect(revalidatePath).toHaveBeenCalledWith('/q/Q0000000', 'page');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.cloudflare.com/client/v4/zones/zone/purge_cache');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string).files).toHaveLength(30);
    expect(JSON.parse(init.body as string).files[0]).toBe('https://example.test/q/Q0000000');
  });

  it('a failed purge is logged and reported; the revalidation still happened', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 500 }));
    const cf = { zoneId: 'zone', token: 'tok' };
    expect(
      await cloudflarePurge(cf, { scope: 'all' }, ORIGIN, fetchImpl as unknown as typeof fetch),
    ).toBe('failed');
    const thrown = vi.fn(async () => {
      throw new Error('network');
    });
    expect(
      await cloudflarePurge(cf, { scope: 'all' }, ORIGIN, thrown as unknown as typeof fetch),
    ).toBe('failed');
    const { d, revalidatePath, log } = deps({
      cloudflare: cf,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const res = await handleRevalidate(req({ scope: 'all' }), d);
    expect(await res.json()).toEqual({ ok: true, purge: 'failed' });
    expect(revalidatePath).toHaveBeenCalled();
    expect(log.error).toHaveBeenCalledWith('cache.purge_failed', { count: 'all' });
    expect(
      JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string),
    ).toEqual({
      purge_everything: true,
    });
  });
});
