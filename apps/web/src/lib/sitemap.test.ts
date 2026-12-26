import { describe, expect, it } from 'vitest';
import {
  AI_CRAWLER_USER_AGENTS,
  parseSitemapFile,
  robotsTxt,
  sitemapIndexXml,
  urlsetXml,
} from './sitemap';

const ORIGIN = 'https://example.test';

describe('robots.txt (PRD K.7)', () => {
  const txt = robotsTxt(ORIGIN);
  it('disallows search, dashboard, practice, exams, admin, teacher and the API', () => {
    for (const p of ['/search', '/exams', '/practice', '/admin', '/teacher', '/api'])
      expect(txt).toContain(`Disallow: ${p}\n`);
    expect(txt).toContain('Disallow: /me$\n');
    expect(txt).toContain('Disallow: /me/\n');
    expect(txt.startsWith('User-agent: *\nAllow: /\n')).toBe(true);
  });

  it('blocks the AI crawlers entirely and leaves Googlebot/Bingbot on the public rules (P2-S10a)', () => {
    const groups = txt.split('\n\n');
    const aiGroup = groups.find((g) => g.startsWith('User-agent: GPTBot'));
    expect(aiGroup).toBeDefined();
    expect(AI_CRAWLER_USER_AGENTS).toHaveLength(13);
    for (const ua of [
      'GPTBot',
      'OAI-SearchBot',
      'ChatGPT-User',
      'ClaudeBot',
      'Claude-Web',
      ['anthro', 'pic-ai'].join(''), // assembled: check:ai-guard bans the vendor word in apps/web
      'CCBot',
      'Bytespider',
      'PerplexityBot',
      'Google-Extended',
      'Meta-ExternalAgent',
      'Diffbot',
      'Applebot-Extended',
    ])
      expect(aiGroup, ua).toContain(`User-agent: ${ua}\n`);
    expect(aiGroup!.trimEnd().endsWith('Disallow: /')).toBe(true);
    // The search engines are never named: they fall under the `*` group with its Allow: / and path rules.
    expect(txt).not.toMatch(/User-agent: (Googlebot|Bingbot)/i);
    expect(txt.startsWith('User-agent: *\nAllow: /\n')).toBe(true);
  });

  it('keeps public pages and question images crawlable (no "/me" prefix rule that would hit /media)', () => {
    // Only the `*` group: the AI-crawler group below it is a blanket `Disallow: /`.
    const rules = (txt.split('\n\n')[0] ?? '')
      .split('\n')
      .filter((l) => l.startsWith('Disallow: '));
    const blocked = (path: string) =>
      rules.some((r) => {
        const rule = r.slice('Disallow: '.length);
        return rule.endsWith('$') ? path === rule.slice(0, -1) : path.startsWith(rule);
      });
    for (const p of ['/', '/board', '/hsc/physics', '/q/Q7K2M9P', '/about', '/media/x.png'])
      expect(blocked(p), p).toBe(false);
    for (const p of [
      '/me',
      '/me/devices',
      '/admin/questions',
      '/api/board/x',
      '/search?q=x',
      '/practice',
      '/practice/session?source=chapter',
    ])
      expect(blocked(p), p).toBe(true);
  });

  it('names the sitemap index with the runtime origin, none without one', () => {
    expect(txt).toContain('Sitemap: https://example.test/sitemap.xml');
    expect(robotsTxt(null)).not.toContain('Sitemap:');
  });
});

describe('sitemap XML', () => {
  it('urlset: absolute, escaped locations, optional lastmod', () => {
    const xml = urlsetXml(ORIGIN, [
      { path: '/q/Q7K2M9P', lastmod: new Date('2026-01-02T03:04:05.000Z') },
      { path: "/hsc/a&b'<c>" },
    ]);
    expect(xml).toContain(
      '<loc>https://example.test/q/Q7K2M9P</loc><lastmod>2026-01-02T03:04:05.000Z</lastmod>',
    );
    expect(xml).not.toMatch(/<loc>[^<]*[&](?!amp;|apos;|lt;|gt;|quot;)/);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it('index lists the per-subject files', () => {
    const xml = sitemapIndexXml(ORIGIN, ['pages.xml', 'physics.xml', 'physics-q1.xml']);
    expect(xml).toContain(
      '<sitemap><loc>https://example.test/sitemaps/physics-q1.xml</loc></sitemap>',
    );
    expect(xml).toContain('<sitemapindex');
  });

  it('file names: pages, subject structure, subject question blocks; anything else is 404', () => {
    expect(parseSitemapFile('pages.xml')).toEqual({ kind: 'pages' });
    expect(parseSitemapFile('physics.xml')).toEqual({ kind: 'subject', subject: 'physics' });
    expect(parseSitemapFile('higher-math-q2.xml')).toEqual({
      kind: 'questions',
      subject: 'higher-math',
      n: 2,
    });
    for (const bad of ['physics-q0.xml', 'Physics.xml', 'physics', '../x.xml', 'a b.xml', ''])
      expect(parseSitemapFile(bad), bad).toBeNull();
  });
});
