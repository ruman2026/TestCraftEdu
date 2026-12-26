import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const req = (path: string, ua?: string) =>
  new NextRequest(`http://localhost${path}`, {
    headers: ua === undefined ? {} : { 'user-agent': ua },
  });

describe('proxy: scraper User-Agent guard on /api (P2-S10a)', () => {
  it('rejects a missing, tiny or headless/scripted User-Agent with a neutral 403', async () => {
    for (const ua of [
      undefined,
      '',
      'x',
      'curl/8.4.0',
      'python-requests/2.31',
      `${CHROME} HeadlessChrome/126`,
    ]) {
      const res = proxy(req('/api/hsc/physics-1st/paper-1/chapter-1', ua));
      expect(res.status, String(ua)).toBe(403);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ code: 'CLIENT_NOT_ALLOWED' });
    }
  });

  it('lets a normal browser User-Agent through', () => {
    const res = proxy(req('/api/practice/session', CHROME));
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('keeps passing the path to server components on staff and student screens', () => {
    const res = proxy(req('/admin/settings', 'curl/8.4.0'));
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/admin/settings');
  });
});
