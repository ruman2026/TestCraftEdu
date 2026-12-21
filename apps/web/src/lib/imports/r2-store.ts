import { AwsClient } from 'aws4fetch';
import type { R2Config } from '@hsc/runtime';
import type { AssetStore, StoredObject } from './asset-store';

/**
 * Cloudflare R2 over its S3 API (path style). Only `media/…` goes to the media bucket, which may later get a
 * public domain; staging and originals stay in the private bucket. Objects are images of at most 2 MB, so
 * bodies are buffered. Anything other than success or "not found" throws.
 */
export function createR2AssetStore(cfg: R2Config): AssetStore {
  const aws = new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: 's3',
    region: cfg.region,
    retries: 3,
  });
  const endpoint = cfg.endpoint.replace(/\/+$/, '');
  const bucketOf = (key: string) =>
    key.startsWith('media/') ? cfg.mediaBucket : cfg.privateBucket;
  const urlOf = (key: string) => {
    if (!/^[A-Za-z0-9/_.-]+$/.test(key) || key.includes('..')) throw new Error('bad asset key');
    return `${endpoint}/${bucketOf(key)}/${key}`;
  };
  const request = (url: string, init: RequestInit = {}) =>
    aws.fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const failed = (op: string, res: Response) => new Error(`R2 ${op} failed (${res.status})`);

  return {
    async put(key, bytes) {
      const res = await request(urlOf(key), {
        method: 'PUT',
        body: Buffer.from(bytes),
        headers: {
          'Content-Type': contentTypeOf(key),
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
      if (!res.ok) throw failed('put', res);
    },
    async has(key) {
      const res = await request(urlOf(key), { method: 'HEAD' });
      if (res.status === 404) return false;
      if (!res.ok) throw failed('head', res);
      return true;
    },
    async get(key) {
      const res = await request(urlOf(key));
      if (res.status === 404) return null;
      if (!res.ok) throw failed('get', res);
      return new Uint8Array(await res.arrayBuffer());
    },
    async copy(from, to) {
      const res = await request(urlOf(to), {
        method: 'PUT',
        headers: { 'x-amz-copy-source': `/${bucketOf(from)}/${from}` },
      });
      if (res.status === 404) return false;
      // S3 can answer 200 and put the error in the body.
      const body = await res.text();
      if (!res.ok || body.includes('<Error>')) throw failed('copy', res);
      return true;
    },
    async delete(key) {
      const res = await request(urlOf(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw failed('delete', res);
    },
    async *list(prefix) {
      let token: string | undefined;
      do {
        const query = new URLSearchParams({ 'list-type': '2', prefix, 'max-keys': '1000' });
        if (token) query.set('continuation-token', token);
        const res = await request(`${endpoint}/${bucketOf(prefix)}?${query}`);
        if (!res.ok) throw failed('list', res);
        const xml = await res.text();
        const page: StoredObject[] = [];
        for (const [, item = ''] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          const key = /<Key>([^<]*)<\/Key>/.exec(item)?.[1];
          const modified = /<LastModified>([^<]*)<\/LastModified>/.exec(item)?.[1];
          if (key && modified) page.push({ key, modifiedAt: new Date(modified) });
        }
        if (page.length) yield page;
        token = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1];
      } while (token);
    },
  };
}

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};
const contentTypeOf = (key: string) =>
  TYPES[key.slice(key.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
