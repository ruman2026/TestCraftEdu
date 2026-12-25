import { createLogger } from '@hsc/runtime';
import { describe, expect, it, vi } from 'vitest';
import { createRevalidateNotifier } from './notify';

const log = createLogger({ service: 'test', level: 'error' });
const SECRET = 's'.repeat(40);

describe('worker → web revalidation hook (PRD K.7)', () => {
  it('is a clean no-op when the web URL or the secret is unset', async () => {
    const fetchImpl = vi.fn();
    for (const cfg of [
      { webUrl: undefined, secret: SECRET },
      { webUrl: 'http://web:3000', secret: undefined },
    ]) {
      const notify = createRevalidateNotifier({
        ...cfg,
        log,
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      expect(await notify({ scope: 'all' })).toBe(false);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('POSTs the body to /api/internal/revalidate with the shared secret', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    const notify = createRevalidateNotifier({
      webUrl: 'http://web:3000',
      secret: SECRET,
      log,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(await notify({ scope: 'all' })).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://web:3000/api/internal/revalidate');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${SECRET}`);
    expect(JSON.parse(init.body as string)).toEqual({ scope: 'all' });
  });

  it('a refused or failed request returns false and never throws (the import job stays done)', async () => {
    for (const impl of [
      async () => new Response('', { status: 401 }),
      async () => {
        throw new Error('ECONNREFUSED');
      },
    ]) {
      const notify = createRevalidateNotifier({
        webUrl: 'http://web:3000',
        secret: SECRET,
        log,
        fetchImpl: vi.fn(impl) as unknown as typeof fetch,
      });
      await expect(notify({ scope: 'all' })).resolves.toBe(false);
    }
  });
});
