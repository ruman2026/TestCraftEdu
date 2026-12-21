import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import { beforeAll, describe, expect, it } from 'vitest';
import { createR2AssetStore } from './r2-store';

// The R2 adapter against a real S3 API (MinIO):
//   docker compose -f infra/docker-compose.dev.yml --profile test up -d --wait minio-test
const cfg = {
  endpoint: process.env['TEST_S3_ENDPOINT'] ?? 'http://127.0.0.1:9100',
  accessKeyId: 'hsc_test',
  secretAccessKey: 'hsc_test_password',
  mediaBucket: 'hsc-test-media',
  privateBucket: 'hsc-test-private',
  region: 'us-east-1',
};
const aws = new AwsClient({ ...cfg, service: 's3' });
const store = createR2AssetStore(cfg);
const sha = createHash('sha256').update(`${process.pid}-${Date.now()}`).digest('hex');
const staging = `imports/0190a000-0000-7000-8000-00000000000c/${sha}.png`;
const media = `media/${sha.slice(0, 2)}/${sha}.png`;
const bytes = new Uint8Array([137, 80, 78, 71, 0, 255]);

const collect = async (prefix: string) => {
  const keys: string[] = [];
  for await (const page of store.list(prefix)) keys.push(...page.map((o) => o.key));
  return keys;
};

beforeAll(async () => {
  for (const b of [cfg.mediaBucket, cfg.privateBucket]) {
    const res = await aws.fetch(`${cfg.endpoint}/${b}`, { method: 'PUT' });
    if (!res.ok && res.status !== 409) throw new Error(`cannot create bucket (${res.status})`);
  }
});

describe('R2 asset store', () => {
  it('puts, reads, copies across buckets, lists and deletes', async () => {
    expect(await store.has(staging)).toBe(false);
    expect(await store.get(staging)).toBeNull();
    await store.put(staging, bytes);
    expect(await store.has(staging)).toBe(true);
    expect(await store.get(staging)).toEqual(bytes);

    expect(await store.copy(staging, media)).toBe(true);
    expect(await store.get(media)).toEqual(bytes);
    expect(await collect('media/')).toContain(media);
    expect(await collect('imports/')).toContain(staging);
    const res = await aws.fetch(`${cfg.endpoint}/${cfg.mediaBucket}/${media}`);
    expect(res.headers.get('content-type')).toBe('image/png');
    // staged files and originals never reach the media bucket
    expect((await aws.fetch(`${cfg.endpoint}/${cfg.mediaBucket}/${staging}`)).status).toBe(404);

    await store.delete(staging);
    await store.delete(media);
    await store.delete(media); // deleting twice is fine
    expect(await store.has(media)).toBe(false);
  });

  it('copy of a missing file is false; a wrong secret throws instead of looking like "not found"', async () => {
    expect(await store.copy(staging, media)).toBe(false);
    const bad = createR2AssetStore({ ...cfg, secretAccessKey: 'wrong-secret' });
    await expect(bad.get(media)).rejects.toThrow('R2 get failed');
    await expect(bad.put(media, bytes)).rejects.toThrow('R2 put failed');
  });

  it('lists past one page', async () => {
    const keys = Array.from({ length: 1005 }, (_, i) => `originals/zz/${sha}-${i}.png`);
    for (let i = 0; i < keys.length; i += 50)
      await Promise.all(keys.slice(i, i + 50).map((k) => store.put(k, bytes)));
    expect((await collect('originals/zz/')).length).toBe(1005);
    for (let i = 0; i < keys.length; i += 50)
      await Promise.all(keys.slice(i, i + 50).map((k) => store.delete(k)));
    expect(await collect('originals/zz/')).toEqual([]);
  }, 120_000);
});
