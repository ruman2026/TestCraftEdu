import { errorFields, type Logger } from '@hsc/runtime';

// Worker → web on-demand ISR revalidation (PRD K.7). After an import commit or rollback the published set of public
// pages changed, so the worker asks web (container network, never the proxy) to revalidate everything; web also
// purges Cloudflare when configured. Best effort: a failure is logged and never fails the import job (pages still
// refresh on their 1-hour ISR window). Unconfigured = a clean no-op.

export type RevalidateBody = { scope: 'all' } | { paths: string[] };
export type Revalidate = (body: RevalidateBody) => Promise<boolean>;

export function createRevalidateNotifier(cfg: {
  webUrl: string | undefined;
  secret: string | undefined;
  log: Logger;
  fetchImpl?: typeof fetch;
}): Revalidate {
  const { webUrl, secret, log } = cfg;
  const fetchImpl = cfg.fetchImpl ?? fetch;
  if (!webUrl || !secret) return () => Promise.resolve(false);
  const url = new URL('/api/internal/revalidate', webUrl).toString();
  return async (body) => {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        log.error('revalidate request refused', { status: res.status });
        return false;
      }
      return true;
    } catch (err) {
      log.error('revalidate request failed', errorFields(err));
      return false;
    }
  };
}
